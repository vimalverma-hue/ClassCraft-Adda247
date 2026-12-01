import {officeZip,xml,type Progress} from './contentFiles';
import {uid,type Asset} from './model';
import type {Element as XmlElement,Document as XmlDocument} from '@xmldom/xmldom';
export type ImportedImage={asset:Asset;anchor:string;sourceName:string;page?:number};
export type DocumentImageRef={id:string;assetId:string;anchor:string;sourceName:string;page?:number};
export type EmbeddedPicture={bytes:Uint8Array;name:string;anchor:string;page?:number};
const all=(n:XmlDocument|XmlElement,tag:string)=>Array.from(n.getElementsByTagNameNS('*',tag));
const attr=(e:XmlElement|undefined,key:string)=>e?.getAttribute(key)||'';
const text=(n:XmlElement)=>all(n,'t').map(e=>e.textContent||'').join(' ').replace(/\s+/g,' ').trim();
const abort=(signal:AbortSignal)=>{if(signal.aborted)throw new DOMException('Cancelled','AbortError');};
export const MAX_DOCUMENT_IMAGES=150,MAX_DOCUMENT_IMAGE_BYTES=40*1024*1024;
function target(base:string,path:string){if(/^[a-z]+:|^\/\//i.test(path))return'';const result:string[]=[];for(const part of (path.startsWith('/')?path:base.slice(0,base.lastIndexOf('/')+1)+path).split('/')){if(part==='..')result.pop();else if(part&&part!=='.')result.push(part);}return result.join('/');}
/** Read only referenced, embedded pictures; external relationships never trigger requests. */
export async function officePictures(bytes:Uint8Array,format:string,signal:AbortSignal):Promise<{pictures:EmbeddedPicture[];warnings:string[]}>{
 const zip=await officeZip(bytes),pictures:EmbeddedPicture[]=[],warnings:string[]=[];let size=0;
 const read=async(path:string)=>{const f=zip.file(path);return f?xml(await f.async('string')):undefined;};
 const relationships=async(path:string)=>{const rel=await read(path.slice(0,path.lastIndexOf('/')+1)+'_rels/'+path.slice(path.lastIndexOf('/')+1)+'.rels');return new Map(rel?all(rel,'Relationship').filter(r=>attr(r,'TargetMode')!=='External').map(r=>[attr(r,'Id'),target(path,attr(r,'Target'))]):[]);};
 const add=async(path:string,anchor:string,page?:number)=>{abort(signal);const f=zip.file(path);if(!f)return;if(pictures.length>=MAX_DOCUMENT_IMAGES){warnings.push('Image limit reached (150). Import remaining images in a smaller file.');return;}const data=await f.async('uint8array');if(size+data.length>MAX_DOCUMENT_IMAGE_BYTES){warnings.push('Embedded images exceed 40 MB. Import remaining images separately.');return;}size+=data.length;pictures.push({bytes:data,name:path,anchor:anchor.slice(0,1600),page});};
 if(format==='docx'){
  const path='word/document.xml',doc=await read(path);if(!doc)return{pictures,warnings};const rels=await relationships(path),paragraphs=all(doc,'p');
  for(const [i,p] of paragraphs.entries()){
   const anchor=text(p)||text(paragraphs[i-1]||p)||text(paragraphs[i+1]||p),seen=new Set<string>();
   for(const node of [...all(p,'blip'),...all(p,'imagedata')]){const id=attr(node,'r:embed')||attr(node,'r:id'),path=rels.get(id);if(path&&!seen.has(path)){seen.add(path);await add(path,anchor);}}
  }
 }else if(format==='pptx'){
  const pres=await read('ppt/presentation.xml');if(!pres)return{pictures,warnings};const order=await relationships('ppt/presentation.xml');
  for(const [i,slide] of all(pres,'sldId').entries()){
   abort(signal);const path=order.get(attr(slide,'r:id'));if(!path)continue;const doc=await read(path);if(!doc)continue;const rels=await relationships(path),anchor=all(doc,'sp').map(text).filter(Boolean).join('\n'),seen=new Set<string>();
   for(const pic of [...all(doc,'pic'),...all(doc,'bg')]){
    if(attr(all(pic,'cNvPr')[0],'hidden')==='1')continue;
    for(const blip of all(pic,'blip')){const image=rels.get(attr(blip,'r:embed'));if(image&&!seen.has(image)){seen.add(image);await add(image,anchor,i+1);}}
   }
  }
 }else{
  const doc=await read('content.xml');if(!doc)return{pictures,warnings};
  for(const image of all(doc,'image')){const path=target('content.xml',attr(image,'xlink:href'));let parent=image.parentNode as XmlElement|null;while(parent?.parentNode&&parent.localName!=='p'&&parent.localName!=='page')parent=parent.parentNode as XmlElement;const anchor=parent?.getElementsByTagNameNS?all(parent,'p').map(p=>p.textContent||'').join('\n'):'';if(path)await add(path,anchor);}
 }
 return{pictures,warnings:[...new Set(warnings)]};
}
/** Rasterise browser-supported embedded formats to safe, portable PNG/JPEG assets. */
export async function pictureAsset(picture:EmbeddedPicture):Promise<Asset>{
 const ext=picture.name.split('.').pop()?.toLowerCase();
 if(!['png','jpg','jpeg','webp','gif','bmp'].includes(ext||''))throw Error('Unsupported embedded image '+picture.name.split('/').pop()+'; use PNG/JPG.');
 if(picture.bytes.length>20*1024*1024)throw Error('Embedded image exceeds 20 MB.');
 const bitmap=await createImageBitmap(new Blob([picture.bytes as BlobPart]));
 try{
  if(bitmap.width*bitmap.height>50000000)throw Error('Embedded image exceeds 50 megapixels.');
  const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  try{canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);return{id:uid(),name:picture.name.split('/').pop()||'Document image',data:canvas.toDataURL(['jpg','jpeg'].includes(ext!)?'image/jpeg':'image/png',.92),width:canvas.width,height:canvas.height};}finally{canvas.width=canvas.height=0;}
 }finally{bitmap.close();}
}
export async function extractDocumentImages(bytes:Uint8Array,name:string,signal:AbortSignal,progress:Progress=()=>{}):Promise<{images:ImportedImage[];warnings:string[]}>{
 abort(signal);const ext=name.split('.').pop()!.toLowerCase();
 if(ext==='pdf')return (await import('./pdfImages')).extractPdfImages(bytes,name,signal,progress);
 let pictures:EmbeddedPicture[]=[],warnings:string[]=[];
 if(['docx','pptx','odt','odp'].includes(ext))({pictures,warnings}=await officePictures(bytes,ext,signal));
 else if(ext==='ppt'){pictures=(await (await import('./pptPictures')).legacyPictures(bytes)).map(p=>({...p,anchor:''}));warnings.push('Legacy PPT images have no slide association. Save as PPTX to keep them beside their source text.');}
 else if(['png','jpg','jpeg','webp','bmp'].includes(ext))pictures=[{bytes,name,anchor:''}];
 else if(ext==='doc')warnings.push('For embedded images in older .doc files, save the document as .docx and upload it.');
 const images:ImportedImage[]=[];let size=0;
 for(const [i,picture] of pictures.entries()){
  abort(signal);progress(`Importing image ${i+1} / ${pictures.length}…`);
  if(images.length>=MAX_DOCUMENT_IMAGES){warnings.push('Image limit reached (150). Import remaining images separately.');break;}
  try{const asset=await pictureAsset(picture);if(size+asset.data.length>MAX_DOCUMENT_IMAGE_BYTES){warnings.push('Imported images exceed 40 MB. Import remaining images separately.');break;}size+=asset.data.length;images.push({asset,anchor:picture.anchor,sourceName:name,page:picture.page});}catch(e){abort(signal);warnings.push(e instanceof Error?e.message:String(e));}
 }
 abort(signal);return{images,warnings};
}

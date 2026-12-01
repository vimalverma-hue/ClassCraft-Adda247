import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import {MAX_PDF_PAGES} from './pdfLimits';
import {pdfLines,type PdfTextItem} from './pdfContent';
import {MAX_DOCUMENT_IMAGES,MAX_DOCUMENT_IMAGE_BYTES,type ImportedImage} from './documentImages';
import type {Progress} from './contentFiles';
import {uid} from './model';
type Matrix=number[];
const multiply=(a:Matrix,b:Matrix):Matrix=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
type Rect={x:number;y:number;w:number;h:number};
/** Visible raster regions, including rotated images and optimised PDF image repeats. */
export function pdfImageRegions(list:{fnArray:number[];argsArray:any[]},ops:Record<string,number>,viewport:Matrix,width:number,height:number):Rect[]{
 let matrix:Matrix=[1,0,0,1,0,0];const stack:Matrix[]=[],regions:Rect[]=[];
 const add=(m:Matrix)=>{const t=multiply(viewport,m),points=[[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>[t[0]*x+t[2]*y+t[4],t[1]*x+t[3]*y+t[5]]),x=Math.max(0,Math.min(...points.map(p=>p[0]))),y=Math.max(0,Math.min(...points.map(p=>p[1]))),w=Math.min(width,Math.max(...points.map(p=>p[0])))-x,h=Math.min(height,Math.max(...points.map(p=>p[1])))-y;
  if(w>3&&h>3&&!regions.some(r=>Math.abs(r.x-x)<1&&Math.abs(r.y-y)<1&&Math.abs(r.w-w)<1&&Math.abs(r.h-h)<1))regions.push({x,y,w,h});
 };
 list.fnArray.forEach((op,i)=>{const args=list.argsArray[i]||[];
  if(op===ops.save)stack.push([...matrix]);else if(op===ops.restore)matrix=stack.pop()||[1,0,0,1,0,0];else if(op===ops.transform)matrix=multiply(matrix,args);
  else if(op===ops.paintImageXObject||op===ops.paintInlineImageXObject||op===ops.paintImageMaskXObject)add(matrix);
  else if(op===ops.paintImageXObjectRepeat||op===ops.paintImageMaskXObjectRepeat){const [,sx,sy,positions]=args;for(let j=0;j<(positions?.length||0);j+=2)add(multiply(matrix,[sx,0,0,sy,positions[j],positions[j+1]]));}
  else if(op===ops.paintInlineImageXObjectGroup)for(const item of args[1]||[])add(multiply(matrix,item.transform));
  else if(op===ops.paintImageMaskXObjectGroup)for(const item of args[0]||[])add(multiply(matrix,item.transform));
 });
 return regions;
}
export async function extractPdfImages(bytes:Uint8Array,name:string,signal:AbortSignal,progress:Progress,assets?:{workerSrc:string;base:string},makeCanvas=()=>document.createElement('canvas')){
 const check=()=>{if(signal.aborted)throw new DOMException('Cancelled','AbortError');};check();
 const pdf=await import('pdfjs-dist/legacy/build/pdf.mjs');pdf.GlobalWorkerOptions.workerSrc=assets?.workerSrc||workerUrl;const base=assets?.base||'/readers/pdfjs/';
 const loading=pdf.getDocument({data:bytes.slice(),useSystemFonts:true,cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/'}),cancel=()=>{void loading.destroy();};signal.addEventListener('abort',cancel,{once:true});
 const images:ImportedImage[]=[],warnings:string[]=[];let size=0,limited=false;
 try{
  const doc=await loading.promise;if(doc.numPages>MAX_PDF_PAGES)throw Error('PDF supports up to '+MAX_PDF_PAGES+' pages.');
  for(let i=1;i<=doc.numPages&&!limited;i++){
   check();progress(`Importing PDF images · page ${i} / ${doc.numPages}…`);const page=await doc.getPage(i);
   try{
    const natural=page.getViewport({scale:1}),scale=Math.min(2,2400/Math.max(natural.width,natural.height)),viewport=page.getViewport({scale}),operators=await page.getOperatorList(),regions=pdfImageRegions(operators,pdf.OPS,viewport.transform,viewport.width,viewport.height);if(!regions.length)continue;
    const content=await page.getTextContent(),anchor=pdfLines(content.items.filter(item=>'str'in item) as PdfTextItem[]).slice(0,1600),canvas=makeCanvas();canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    try{
     await page.render({canvas,canvasContext:canvas.getContext('2d')!,viewport}).promise;
     for(const [index,region] of regions.entries()){
      check();if(images.length>=MAX_DOCUMENT_IMAGES){limited=true;break;}
      const crop=makeCanvas();crop.width=Math.ceil(region.w);crop.height=Math.ceil(region.h);
      try{
       crop.getContext('2d')!.drawImage(canvas,region.x,region.y,region.w,region.h,0,0,crop.width,crop.height);const data=crop.toDataURL('image/png');
       if(size+data.length>MAX_DOCUMENT_IMAGE_BYTES){limited=true;break;}size+=data.length;
       images.push({asset:{id:uid(),name:`Page ${i} · image ${index+1}`,data,width:crop.width,height:crop.height},anchor,sourceName:name,page:i});
      }finally{crop.width=crop.height=0;}
     }
    }finally{canvas.width=canvas.height=0;}
   }finally{page.cleanup();}
  }
  if(limited)warnings.push('Image import reached 150 images or 40 MB. Text remains available; import remaining images in a smaller PDF.');
  return{images,warnings};
 }finally{signal.removeEventListener('abort',cancel);await loading.destroy();}
}

import JSZip from 'jszip';
import type {Element,ResolvedSlide} from './model';
import {contentTextGroups,contentTextBox,contentTextRows} from './contentTextBox';
import {nativeText} from './nativeText';
import {EMOJI_FONT} from './emoji';

const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const emu=(n:number)=>Math.round(n*6350);
/** A single DrawingML text body. Explicit paragraph origins and tab stops preserve the layout. */
export function contentTextBody(elements:Element[]){
 const frame=contentTextBox(elements);if(!frame)return'';
 const rows=contentTextRows(elements);
 const paragraphs=rows.map((row,index)=>{
  const lineHeight=Math.max(...row.parts.map(p=>(p.element.size||26)*2*(p.element.lineHeight||1.35))),step=index+1<rows.length?rows[index+1].y-row.y:lineHeight,height=Math.min(lineHeight,step),after=Math.max(0,step-height);
  const stops=row.parts.slice(1).map(part=>`<a:tab pos="${emu(part.x-frame.x)}" algn="l"/>`).join('');
  const props=`<a:pPr marL="${emu(row.parts[0].x-frame.x)}" marR="0" indent="0" algn="l"><a:lnSpc><a:spcPts val="${Math.max(1,Math.round(height*50))}"/></a:lnSpc><a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="${Math.round(after*50)}"/></a:spcAft>${stops?'<a:tabLst>'+stops+'</a:tabLst>':''}<a:buNone/></a:pPr>`;
  const content=row.parts.map((part,i)=>{
   const e=part.element,size=e.size||26;
   const native=nativeText({...e,id:'content-row',editId:undefined,directionLines:undefined,directionColor:undefined,runs:part.runs,lines:undefined,text:part.runs.map(r=>r.text).join(''),justifiedLines:undefined,questionInset:undefined,highlight:undefined},true);
   const runs=native.flatMap(r=>part.spacing?r.text.split(/( +)/).filter(Boolean).map(text=>({...r,text})):r).map(r=>{
    const font=r.options?.fontFace||e.font||'Noto Sans Devanagari',colour=r.options?.color||(e.color||'#171925').replace('#',''),bold=r.options?.bold??e.bold;
    const spacing=part.spacing&&/^ +$/.test(r.text)?` spc="${Math.round(part.spacing*50)}"`:'';
    const alpha=font===EMOJI_FONT?0:Math.round((e.opacity??1)*100000);
    return `<a:r><a:rPr lang="en-US" sz="${Math.round(size*100)}" b="${bold?'1':'0'}"${spacing}><a:solidFill><a:srgbClr val="${esc(colour.toUpperCase())}"><a:alpha val="${alpha}"/></a:srgbClr></a:solidFill><a:latin typeface="${esc(font)}"/><a:ea typeface="${esc(font)}"/><a:cs typeface="${esc(font)}"/></a:rPr><a:t xml:space="preserve">${esc(r.text)}</a:t></a:r>`;
   }).join('');
   return(i?`<a:r><a:rPr sz="${Math.round(size*100)}" b="${e.bold?1:0}"/><a:t xml:space="preserve">\t</a:t></a:r>`:'')+runs;
  }).join('');
  return`<a:p>${props}${content}<a:endParaRPr lang="en-US" sz="${Math.round((row.parts[0].element.size||26)*100)}"/></a:p>`;
 }).join('');
 return`<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t" rtlCol="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paragraphs}</p:txBody>`;
}
export async function writeContentTextBodies(bytes:ArrayBuffer,slides:ResolvedSlide[]){
 const zip=await JSZip.loadAsync(bytes);
 for(const [index,slide] of slides.entries()){
  const bodies=new Map(contentTextGroups(slide.elements).map(g=>['ClassSlide Content'+(g.id==='slide-content'?'':' '+g.id),contentTextBody(g.parts)]));if(!bodies.size)continue;
  const path=`ppt/slides/slide${index+1}.xml`,file=zip.file(path);if(!file)throw Error('Missing content slide.');
  const xml=await file.async('string');let found=false;
  const result=xml.replace(/<p:sp\b[^>]*>[\s\S]*?<\/p:sp>/g,shape=>{
   const name=/name="([^"]+)"/.exec(shape)?.[1],body=bodies.get(name||'');if(!body)return shape;found=true;
   return shape.replace(/<p:txBody>[\s\S]*?<\/p:txBody>/,body);
  });
  if(!found)throw Error('The editable content box was not created.');zip.file(path,result);
 }
 return zip.generateAsync({type:'arraybuffer',compression:'DEFLATE'});
}

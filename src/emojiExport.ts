import {paragraphRunLines} from './paragraphLayout';
import type PptxGenJS from 'pptxgenjs';
import type {Element} from './model';
import {emojiRuns,EMOJI_FONT,emojiSource} from './emoji';
import {highlightedRuns} from './textHighlight';
import {measure} from './parser';
import {nativeText} from './nativeText';

const images=new Map<string,string>();
async function emojiImage(text:string){
 let data=images.get(text);if(data)return data;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=160;const ctx=canvas.getContext('2d')!;
 try{const response=await fetch(emojiSource(text));if(!response.ok||!response.headers.get('content-type')?.includes('svg'))throw Error('No bundled emoji');const svg=await response.text(),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));try{const image=new Image();image.src=url;await image.decode();ctx.drawImage(image,0,0,160,160);}finally{URL.revokeObjectURL(url);}}
 catch{ctx.font=`128px "${EMOJI_FONT}","Apple Color Emoji"`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,80,80);}
 data=canvas.toDataURL('image/png');images.set(text,data);return data;
}
/** Embed emoji as portable colour images, leaving surrounding words as editable native text. */
export async function addEmojiText(slide:PptxGenJS.Slide,element:Element,name:string,imagesOnly=false){
 type Part={text:string;emoji:boolean;font:string;bold:boolean;color:string;width:number};
 const size=element.size||26,lineHeight=size*2*(element.lineHeight||1.35),lines:Part[][]=[[]];
 for(const run of highlightedRuns(element))for(const part of emojiRuns(run.text)){
  const font=part.emoji?EMOJI_FONT:run.font||element.font||'Noto Sans Devanagari',bold=part.emoji?false:run.bold??element.bold??false,color=run.color||element.color||'#171925';
  part.text.split('\n').forEach((text,i)=>{if(i)lines.push([]);if(text)lines.at(-1)!.push({text,emoji:part.emoji,font,bold,color,width:measure(text,size,font,bold)});});
 }
 for(const [line,originalParts] of lines.entries()){
  const spacing=paragraphRunLines(element)[line]?.spacing||0;const parts=spacing?originalParts.flatMap(part=>part.emoji?[part]:part.text.split(/( +)/).filter(Boolean).map(text=>({...part,text,width:measure(text,size,part.font,part.bold)+(text.match(/ /g)||[]).length*spacing}))):originalParts;
  const width=parts.reduce((sum,part)=>sum+part.width,0);let x=element.x+(line?element.questionInset||0:0)+(element.align==='right'?element.w-width:element.align==='center'?(element.w-width)/2:0),y=element.y+line*lineHeight;
  for(const [i,part] of parts.entries()){
   const objectName=name+' '+line+' '+i;
   if(part.emoji){const side=size*2;slide.addImage({data:await emojiImage(part.text),x:(x+(part.width-side)/2)/144,y:(y+(lineHeight-side)/2)/144,w:side/144,h:side/144,altText:part.text,objectName:objectName+' Emoji',transparency:Math.round((1-(element.opacity??1))*100)});}
   else if(!imagesOnly)slide.addText(nativeText({...element,text:part.text,lines:undefined,runs:undefined,font:part.font,bold:part.bold,color:part.color,highlight:undefined,hindiFont:undefined,englishFont:undefined}),{x:x/144,y:y/144,w:(part.width+2)/144,h:lineHeight/144,fontFace:part.font,fontSize:size,bold:part.bold,color:part.color.replace('#',''),margin:0,wrap:false,breakLine:false,paraSpaceAfter:0,lineSpacing:size*(element.lineHeight||1.35),valign:'top',objectName,transparency:Math.round((1-(element.opacity??1))*100)});
   x+=part.width;
  }
 }
}

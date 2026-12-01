import {PSM,type Worker,type Page} from 'tesseract.js';

export type OcrPicture={crop?:{left:number;top:number;right:number;bottom:number};rotation?:number;flipH?:boolean;flipV?:boolean};
export type CanvasFactory=()=>HTMLCanvasElement;
export const OCR_MAX_EDGE=4200,OCR_MAX_PIXELS=14000000;
export function ocrScale(width:number,height:number,requested=2){
 return Math.min(requested,OCR_MAX_EDGE/Math.max(width,height),Math.sqrt(OCR_MAX_PIXELS/(width*height)));
}

/** Keep antialiasing and Hindi vowel marks; normalize polarity without destructive thresholding. */
export function prepareOcrCanvas(source:HTMLCanvasElement,factory:CanvasFactory=()=>document.createElement('canvas')){
 const canvas=factory(),border=20;canvas.width=source.width+border*2;canvas.height=source.height+border*2;
 const ctx=canvas.getContext('2d',{willReadFrequently:true})!;ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,border,border);
 const pixels=ctx.getImageData(border,border,source.width,source.height),hist=new Uint32Array(256),data=pixels.data;
 for(let i=0;i<data.length;i+=16){const v=Math.round(data[i]*.299+data[i+1]*.587+data[i+2]*.114);hist[v]++;}
 const total=hist.reduce((a,b)=>a+b,0);let count=0,median=255;for(let i=0;i<256;i++){count+=hist[i];if(count>=total*.5){median=i;break;}}
 const inverted=median<110;
 for(let i=0;i<data.length;i+=4){let v=Math.round(data[i]*.299+data[i+1]*.587+data[i+2]*.114);if(inverted)v=255-v;data[i]=data[i+1]=data[i+2]=v;data[i+3]=255;}
 ctx.putImageData(pixels,border,border);return canvas;
}

export function ocrResult(data:Pick<Page,'text'|'confidence'|'blocks'>){
 // Remove only low-confidence line/ruling debris. Never discard words, numbers, maths or emoji.
 const debris=new Set<string>();
 for(const block of data.blocks||[])for(const paragraph of block.paragraphs||[])for(const line of paragraph.lines||[]){
  const text=line.text.trim();if(line.confidence<25&&/^[|¦_~`]+(?:\s+[|¦_~`]+)*$/.test(text))debris.add(text);
 }
 const text=data.text.replace(/\r\n?/g,'\n').replace(/[\u0000\u000c]/g,'').split('\n').filter(line=>!debris.has(line.trim())).join('\n').replace(/[ \t]+\n/g,'\n').replace(/\n{4,}/g,'\n\n\n').trim();
 return{text,confidence:data.confidence};
}
export function preferOcrResult(primary:{text:string;confidence:number},alternative:{text:string;confidence:number}){
 const length=(s:string)=>(s.match(/[\p{L}\p{N}]/gu)||[]).length,a=length(primary.text),b=length(alternative.text);
 if(!a)return b?alternative:primary;
 // A high confidence title alone must not replace a complete page.
 return b>=a*.9&&alternative.confidence>primary.confidence+3?alternative:primary;
}
export async function recognizeOcrCanvas(worker:Worker,source:HTMLCanvasElement,check:()=>void,progress:(message:string)=>void=()=>{},factory?:CanvasFactory){
 check();const prepared=prepareOcrCanvas(source,factory);
 const run=async(psm:PSM)=>{
  check();await worker.setParameters({tessedit_pageseg_mode:psm,user_defined_dpi:'300',preserve_interword_spaces:'1'});
  check();const result=await worker.recognize(prepared,{rotateAuto:true},{text:true,blocks:true});check();return ocrResult(result.data);
 };
 try{const first=await run(PSM.AUTO);if(first.text&&first.confidence>=78)return first;
  progress('OCR · checking difficult text…');return preferOcrResult(first,await run(PSM.SPARSE_TEXT));
 }finally{prepared.width=0;prepared.height=0;}
}

export function combineNativeAndOcr(native:string,recognized:string){
 const key=(value:string)=>value.replace(/\s+/g,' ').trim();const nativeLines=native.split('\n').filter(line=>line.trim()),known=new Set(nativeLines.map(key));
 const extra=recognized.split('\n').filter(line=>!line.trim()||!known.has(key(line))).join('\n').trim();
 return[native.trim(),extra].filter(Boolean).join('\n\n');
}

/** Ignore small logos; detect large raster content even when the PDF has a selectable header. */
export function hasLargePdfImage(list:{fnArray:ArrayLike<number>;argsArray:any[]},ops:Record<string,number>,pageArea:number){
 let matrix=[1,0,0,1,0,0];const stack:number[][]=[];
 for(let i=0;i<list.fnArray.length;i++){const op=list.fnArray[i],args=list.argsArray[i];
  if(op===ops.save)stack.push([...matrix]);else if(op===ops.restore)matrix=stack.pop()||[1,0,0,1,0,0];
  else if(op===ops.transform&&args){const [a,b,c,d,e,f]=matrix,[g,h,j,k,l,m]=args;matrix=[a*g+c*h,b*g+d*h,a*j+c*k,b*j+d*k,a*l+c*m+e,b*l+d*m+f];}
  else if([ops.paintImageXObject,ops.paintInlineImageXObject,ops.paintImageMaskXObject].includes(op)&&Math.abs(matrix[0]*matrix[3]-matrix[1]*matrix[2])>pageArea*.2)return true;
 }return false;
}

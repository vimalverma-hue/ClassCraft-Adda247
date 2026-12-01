import {createWorker,type Worker} from 'tesseract.js';
import type {Progress} from './contentFiles';
import {ocrScale,recognizeOcrCanvas,type OcrPicture} from './ocrQuality';
export type OcrLanguage='hin+eng'|'eng'|'hin';
export type OcrSettings={mode:'off'|'auto'|'full';language:OcrLanguage};
export const defaultOcr:OcrSettings={mode:'auto',language:'hin+eng'};
export function abortError(){return new DOMException('Extraction cancelled','AbortError');}
export function checkAbort(signal:AbortSignal){if(signal.aborted)throw abortError();}
function cancellable<T>(promise:Promise<T>,signal:AbortSignal){return new Promise<T>((resolve,reject)=>{const stop=()=>reject(abortError());signal.addEventListener('abort',stop,{once:true});if(signal.aborted)stop();promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop));});}
export function needsOcr(text:string,mode:OcrSettings['mode']){return mode==='full'||(mode==='auto'&&text.replace(/\s/g,'').length<40);}
export function createOcrReader(settings:OcrSettings,signal:AbortSignal,progress:Progress){
 let worker:Worker|undefined,ready:Promise<Worker>|undefined,closed=false;
 const close=()=>{closed=true;void worker?.terminate();worker=undefined;};signal.addEventListener('abort',close,{once:true});
 async function recognize(image:HTMLCanvasElement){
  checkAbort(signal);if(closed)throw abortError();
  ready??=createWorker(settings.language==='hin+eng'?'eng+hin':settings.language,1,{workerPath:'/readers/ocr/worker.min.js',corePath:'/readers/ocr',langPath:'/readers/ocr/lang',cachePath:'classcraft-ocr-best-v2',workerBlobURL:false,logger:m=>progress(`OCR Â· ${m.status}${typeof m.progress==='number'?' '+Math.round(m.progress*100)+'%':''}`)}).then(w=>{if(closed){void w.terminate();throw abortError();}worker=w;return w;});
  const w=await cancellable(ready,signal);checkAbort(signal);return cancellable(recognizeOcrCanvas(w,image,()=>checkAbort(signal),progress),signal);
 }
 return{recognize,close:()=>{signal.removeEventListener('abort',close);close();}};
}
export async function imageCanvas(bytes:Uint8Array,name:string,picture:OcrPicture={}){
 const ext=name.split('.').pop()?.toLowerCase();if(!['png','jpg','jpeg','webp','bmp','gif','tif','tiff'].includes(ext||''))throw Error(`OCR cannot read ${name.split('/').pop()}. Convert this picture to PNG/JPG first.`);
 const image=await createImageBitmap(new Blob([bytes as BlobPart]));try{
  if(image.width*image.height>40000000)throw Error('Picture exceeds 40 megapixels. Resize it before OCR.');
  const crop=picture.crop||{left:0,top:0,right:0,bottom:0},x=image.width*crop.left,y=image.height*crop.top,w=image.width*(1-crop.left-crop.right),h=image.height*(1-crop.top-crop.bottom);
  if(w<=0||h<=0)throw Error('Picture crop is empty.');
  const angle=(picture.rotation||0)*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle)),rw=w*c+h*s,rh=w*s+h*c,scale=ocrScale(rw,rh);
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(rw*scale));canvas.height=Math.max(1,Math.round(rh*scale));const context=canvas.getContext('2d')!;context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.translate(canvas.width/2,canvas.height/2);context.rotate(angle);context.scale(picture.flipH?-1:1,picture.flipV?-1:1);context.drawImage(image,x,y,w,h,-w*scale/2,-h*scale/2,w*scale,h*scale);return canvas;
 }finally{image.close();}
}

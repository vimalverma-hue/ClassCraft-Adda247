import {resolveSlide} from './layout';
import type {Project,Slide,TemplateSet,ResolvedSlide} from './model';
/** Object identity lets untouched slide previews survive edits and image drags elsewhere. */
export function createPreviewResolver(){
 let context:unknown[]=[],cache=new WeakMap<Slide,{page:number;value:ResolvedSlide}>();
 return(p:Project,t:TemplateSet)=>{const next=[p.style,p.theme,p.assets,p.fonts,p.timer,t];if(next.some((v,i)=>v!==context[i])){context=next;cache=new WeakMap();}
  const frameCache=cache,result:ResolvedSlide[]=new Array(p.slides.length);
  // The canvas and visible thumbnails request their pages. Offscreen slides do no
  // wrapping, font measurement or image-flow work during colour-picker drags.
  p.slides.forEach((s,i)=>Object.defineProperty(result,i,{enumerable:true,get:()=>{const page=({...p.theme,...s.theme}).pageNumbers?i:0,old=frameCache.get(s);if(old?.page===page)return old.value;const value=resolveSlide(p,s,t,i);frameCache.set(s,{page,value});return value;}}));return result;
 };
}

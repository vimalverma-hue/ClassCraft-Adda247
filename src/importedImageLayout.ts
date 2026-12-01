import type {Project,Slide,SlideImage} from './model';
import {contentGeometry} from './parser';
const key=(text:string)=>text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function anchorItem(anchor:string,items:string[]){const a=key(anchor),words=a.split(' '),phrases=words.map((_,i)=>words.slice(i,i+4).join(' ')).filter(s=>s.length>8);let best=0,score=0;items.forEach((item,i)=>{const b=key(item),value=(b.includes(a)&&a?a.length+100:0)+phrases.reduce((n,v)=>n+(b.includes(v)?v.length:0),0);if(value>score){best=i;score=value;}});return best;}
/** Automatic imported pictures sit on the divider; manually moved frames stay put. */
export function arrangeImportedImages(p:Project,s:Slide):Slide{
 const pictures=(s.images||[]).filter(i=>i.autoPlacement);if(!pictures.length)return s;
 const g=contentGeometry(p,s),side=({...p.style,...s.style}).contentPlacement==='side-by-side',gap=18,cellH=Math.min(280,(g.h-gap*(pictures.length-1))/pictures.length),cellW=side?320:400;
 const total=pictures.reduce((n,i)=>{const a=p.assets[i.assetId];return n+Math.min(cellH,a?cellW*a.height/a.width:i.placement.h);},0)+gap*(pictures.length-1);let y=side?g.y+Math.max(0,(g.h-total)/2):g.y;
 return{...s,images:s.images!.map(image=>{if(!image.autoPlacement)return image;const a=p.assets[image.assetId],ratio=a?a.width/a.height:image.placement.w/image.placement.h,h=Math.max(20,Math.min(cellH,cellW/ratio)),w=h*ratio,placement={...image.placement,x:side?g.x+g.w/2-w/2:g.x+g.w-w,y,w,h};y+=h+gap;return{...image,placement};})};
}
export function imagesWithAnchors(p:Project,s:Slide):SlideImage[]{return(s.images||[]).map(image=>({...image,contentAnchor:image.contentAnchor||p.documentImages?.find(ref=>'image-import-'+ref.id===image.id)?.anchor}));}

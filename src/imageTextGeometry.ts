import type {Slide} from './model';
type Box={x:number;y:number;w:number;h:number};
export function imageTextGeometry(area:Box,s:Slide):Box{
 let boxes=[area];
 for(const image of s.images||[]){
  if(!image.wrapText)continue;const p=image.placement,gap=22,obstacle={x:p.x-gap,y:p.y-gap,w:p.w+gap*2,h:p.h+gap*2};
  boxes=boxes.flatMap(b=>{
   const x=Math.max(b.x,obstacle.x),y=Math.max(b.y,obstacle.y),right=Math.min(b.x+b.w,obstacle.x+obstacle.w),bottom=Math.min(b.y+b.h,obstacle.y+obstacle.h);if(x>=right||y>=bottom)return[b];
   return[{x:b.x,y:b.y,w:x-b.x,h:b.h},{x:right,y:b.y,w:b.x+b.w-right,h:b.h},{x:b.x,y:b.y,w:b.w,h:y-b.y},{x:b.x,y:bottom,w:b.w,h:b.y+b.h-bottom}].filter(r=>r.w>=320&&r.h>=100);
  }).sort((a,b)=>b.w*b.h-a.w*a.h).slice(0,64);
 }
 return boxes[0]||{...area,w:0,h:0};
}

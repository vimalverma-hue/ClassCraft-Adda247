import {contentTextGroups,contentTextBox,CONTENT_TEXT_BOX,isContentText} from './contentTextBox';
import type {Element,Project,Slide,TextPlacement,TextFrame} from './model';
import {measure} from './parser';
import {fixedSlot} from './classSlides';
import {moveImageBox,type ResizeCorner} from './slideImages';

export const canPlaceText=(e:Element)=>e.kind==='text'&&!!e.editable&&!e.textBox&&!e.id.startsWith('answer-reveal');
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
/** The handles fit the rendered lines, including bilingual text, rather than unused textbox space. */
export function textFrame(e:Element):TextFrame{
 if(e.id.startsWith(CONTENT_TEXT_BOX))return{x:e.x,y:e.y,w:e.w,h:e.h,size:e.size||26};
 const lines=e.lines||(e.text||'').split('\n'),size=e.size||26,justified=e.justifiedLines?.some(Boolean);
 const w=justified?e.w:Math.min(e.w,Math.max(12,...lines.map((line,i)=>measure(line,size,e.font||'Noto Sans Devanagari',e.bold,e)+(i?e.questionInset||0:0)))+4);
 return{x:e.x+(e.w-w)*(e.align==='right'?1:e.align==='center'?.5:0),y:e.y,w,h:Math.max(1,lines.length)*size*2*(e.lineHeight||1.35),size};
}
export function placeText(e:Element,value:TextPlacement):Element{
 const origin=e.textOrigin||textFrame(e),bounds=e.textBounds||{x:0,y:0,w:1920,h:1080},limit=Math.min(bounds.w/origin.w,bounds.h/origin.h,120/origin.size),scale=clamp(value.scale,Math.min(limit,8/origin.size),limit);
 const w=origin.w*scale,h=origin.h*scale,x=clamp(origin.x+value.dx,bounds.x,bounds.x+bounds.w-w),y=clamp(origin.y+value.dy,bounds.y,bounds.y+bounds.h-h);
 return{...e,x,y,w,h,questionInset:e.questionInset?e.questionInset/(e.textPlacement?.scale||1)*scale:undefined,size:origin.size*scale,textOrigin:origin,textPlacement:{dx:x-origin.x,dy:y-origin.y,scale}};
}
export function dragText(e:Element,mode:'move'|ResizeCorner,dx:number,dy:number):TextPlacement{
 const origin=e.textOrigin||textFrame(e),start=e.textPlacement?{x:e.x,y:e.y,w:e.w,h:e.h}:origin;
 const frame=moveImageBox(start,mode,dx,dy,1920,1080,true,12),requested=mode==='move'?(e.textPlacement?.scale||1):frame.w/origin.w;
 const scale=placeText({...e,textOrigin:origin},{dx:0,dy:0,scale:requested}).textPlacement!.scale;
 const x=mode!=='move'&&mode.includes('w')?start.x+start.w-origin.w*scale:frame.x,y=mode!=='move'&&mode.includes('n')?start.y+start.h-origin.h*scale:frame.y;
 return placeText({...e,textOrigin:origin},{dx:x-origin.x,dy:y-origin.y,scale}).textPlacement!;
}
/** Shared final geometry for preview, presentation and editable PowerPoint export. */
export function placeSlideText(elements:Element[],s:Slide):Element[]{
 const origins=new Map<string,Element>();
 const placed=elements.map(e=>{if(!canPlaceText(e))return e;const base={...e,textOrigin:textFrame(e)};origins.set(e.id,base);return s.textPlacements?.[e.id]?placeText(base,s.textPlacements[e.id]):base;});
 // A theory bullet belongs to its point and follows that point's transform.
 return placed.map(e=>{if(!e.id.startsWith('theory-bullet-'))return e;const id=e.id.replace('theory-bullet-','theory-item-'),origin=origins.get(id)?.textOrigin,value=s.textPlacements?.[id];if(!origin||!value)return e;const target=placed.find(item=>item.id===id)!,ratio=target.textPlacement?.scale||1;return{...e,x:target.x+(e.x-origin.x)*ratio,y:target.y+(e.y-origin.y)*ratio,w:e.w*ratio,h:e.h*ratio,size:(e.size||26)*ratio};});
}
export function changeTextPlacement(p:Project,selected:string,all:boolean,id:string,value:TextPlacement|null,resolve:(s:Slide,i:number)=>Element[]):Project{
 const current=p.slides.find(s=>s.id===selected);if(!current)return p;const bulk=all&&!fixedSlot(current);let changed=false;
 const slides=p.slides.map((s,i)=>{if(!(bulk?!fixedSlot(s):s.id===selected)||s.locked)return s;const resolved=resolve(s,i),element=id.startsWith(CONTENT_TEXT_BOX)?contentTextBox(contentTextGroups(resolved).find(g=>g.id===id)?.parts||[]):resolved.find(e=>e.id===id&&canPlaceText(e));if(id===CONTENT_TEXT_BOX&&resolved.some(e=>isContentText(e)&&s.lockedElements.includes(e.editId||e.id)))return s;if(!element||s.lockedElements.includes(element.editId||id)||s.lockedElements.includes(id))return s;
  const textPlacements={...s.textPlacements};if(value)textPlacements[id]=id.startsWith(CONTENT_TEXT_BOX)?value:placeText(element,value).textPlacement!;else delete textPlacements[id];changed=true;return{...s,textPlacements,manual:true};
 });return changed?{...p,slides}:p;
}
export function validateTextPlacements(value:unknown){
 if(value===undefined)return;if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length>2000)throw Error('Invalid text positions.');
 for(const [id,item] of Object.entries(value)){const p=item as TextPlacement;if(!id||id.length>300||!p||!['dx','dy','scale'].every(key=>typeof p[key as keyof TextPlacement]==='number'&&Number.isFinite(p[key as keyof TextPlacement]))||Math.abs(p.dx)>1920||Math.abs(p.dy)>1080||p.scale<=0||p.scale>15)throw Error('Invalid text position or size.');}
}

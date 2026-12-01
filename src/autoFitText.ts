import type {Project,Slide,TemplateSet} from './model';
import {resolveSlide} from './layout';
import {contentGeometry} from './parser';
import {fixedSlot} from './classSlides';

/** Try the largest readable size before pagination. Saved sizes also drive PPT export. */
export function fitSlideText(p:Project,s:Slide,t:TemplateSet):Slide{
 if(s.locked||s.lockedElements.length||fixedSlot(s)||s.kind!=='teaching')return s;
 const fits=(slide:Slide)=>{const g=contentGeometry(p,slide),r=resolveSlide(p,slide,t,0);return r.elements.filter(e=>!e.textBox&&/^(body|question|option-|passage|theory-|table)/.test(e.id)).every(e=>e.y+e.h<=g.y+g.h+1&&(!e.lines||(e.lines.length*(e.size||26)*2*(e.lineHeight||1.35)<=e.h+2)));};
 if(fits(s))return s;
 const st={...p.style,...s.style},floor=Math.min(15,st.size),candidate=(size:number):Slide=>({...s,style:{...s.style,size,optionSize:Math.max(Math.min(15,st.optionSize),Math.round(st.optionSize*size/st.size)),titleSize:Math.max(Math.min(15,st.titleSize),Math.round(st.titleSize*size/st.size))}});
 let low=floor,high=st.size;
 if(!fits(candidate(low)))return candidate(low);
 while(high-low>.5){const mid=Math.floor((low+high)*2)/4;if(fits(candidate(mid)))low=mid;else high=mid;}
 return candidate(low);
}
export function autoFitText(p:Project,t:TemplateSet,previous?:Project):Project{
 const unchanged=previous&&p.style===previous.style&&p.theme===previous.theme&&p.fonts===previous.fonts?new Set(previous.slides):undefined;
 let changed=false;const slides=p.slides.map(s=>{if(unchanged?.has(s))return s;const next=fitSlideText(p,s,t);changed||=next!==s;return next;});return changed?{...p,slides}:p;
}

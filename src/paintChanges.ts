import type {Project} from './model';
const stylePaint=new Set(['color','headingColor','labelColor','bulletColor','questionHindiColor','questionEnglishColor','highlight','highlightColor']);
const themePaint=new Set(['background','headerColor','accent','textColor','headerTextColor']);
function same(a:object,b:object,ignore:Set<string>){const x=a as Record<string,unknown>,y=b as Record<string,unknown>;return [...new Set([...Object.keys(x),...Object.keys(y)])].every(k=>ignore.has(k)||x[k]===y[k]);}
/** Colour changes never measure text, shrink fonts or repaginate a content chain. */
export function onlyPaintChanges(p:Project,old:Project){
 if(p.id!==old.id||p.assets!==old.assets||p.fonts!==old.fonts||!same(p.style,old.style,stylePaint)||!same(p.theme,old.theme,themePaint)||p.slides.length!==old.slides.length)return false;
 const slidePaint=new Set(['style','theme','answerColor']);
 return p.slides.every((s,i)=>{const before=old.slides[i];return s===before||same(s,before,slidePaint)&&same(s.style,before.style,stylePaint)&&same(s.theme||{},before.theme||{},themePaint);});
}

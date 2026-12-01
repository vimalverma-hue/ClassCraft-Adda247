import {uid,type Element,type Project,type ResolvedSlide,type Slide} from './model';
import {fixedSlot} from './classSlides';
import {slideTimer} from './timers';

const paragraph=(e:Element)=>e.kind==='text'&&!e.textBox&&/^(body|passage|theory-(?:title|item-|bullet-))/.test(e.id);
export function canCreateTeachingSpace(s:Slide,resolved:ResolvedSlide,e?:Element){
 return !s.teachingSpace&&!s.locked&&!fixedSlot(s)&&s.layout!=='mcq'&&!!e&&paragraph(e)&&!s.lockedElements.includes(e.editId||e.id)&&resolved.elements.some(v=>v.id==='language-divider');
}
/** Remove the right content lane before manual transforms; the left lane stays editable. */
export function teachingSpaceElements(elements:Element[],s:Slide){
 if(!s.teachingSpace)return elements;const divider=elements.find(e=>e.id==='language-divider');
 return divider?elements.filter(e=>!paragraph(e)||e.x<divider.x):elements;
}
export function createTeachingSpace(p:Project,slideId:string,resolved:ResolvedSlide,selected?:Element):{project:Project;focus:string}{
 const at=p.slides.findIndex(s=>s.id===slideId),source=p.slides[at];
 if(!source||!canCreateTeachingSpace(source,resolved,selected))return{project:p,focus:slideId};
 const divider=resolved.elements.find(e=>e.id==='language-divider')!,mid=divider.x+divider.w/2;
 const copy=structuredClone(source),timer=slideTimer(p,source),picture=resolved.elements.find(e=>e.id==='content-image');
 const next:Slide={...copy,id:uid(),name:'Teaching space',manual:true,teachingSpace:true,teachingSpaceSource:source.id,
  style:{...p.style,...copy.style,contentPlacement:'side-by-side'},
  asIsFlow:undefined,theoryFlow:undefined,theoryLanguages:undefined,passageFlow:undefined,mcqFlow:undefined,languages:undefined,continuation:undefined,
  images:copy.images?.filter(i=>i.placement.x+i.placement.w/2<=mid),
  textBoxes:copy.textBoxes?.filter(b=>b.x+b.w/2<mid),
  image:picture&&picture.x+picture.w/2>mid?undefined:copy.image,
  timer:timer&&timer.x+timer.size/2<mid?{...timer}:null,
 };
 return{project:{...p,slides:[...p.slides.slice(0,at+1),next,...p.slides.slice(at+1)]},focus:next.id};
}
/** Snapshot the originals so a new copy is never copied again in the same batch. */
export function createAllTeachingSpaces(p:Project,selected:string,resolve:(s:Slide,index:number)=>ResolvedSlide){
 const existing=new Set(p.slides.flatMap(s=>s.teachingSpaceSource?[s.teachingSpaceSource]:[]));
 const slides:Slide[]=[];let count=0,focus='';
 for(const [index,s] of p.slides.entries()){
  slides.push(s);
  if(s.teachingSpace||s.locked||fixedSlot(s)||s.layout==='mcq'||existing.has(s.id)||p.slides[index+1]?.teachingSpace&&!p.slides[index+1].teachingSpaceSource)continue;
  const view=resolve(s,index),e=view.elements.find(e=>canCreateTeachingSpace(s,view,e));if(!e)continue;
  const result=createTeachingSpace(p,s.id,view,e),copy=result.project.slides[index+1];
  slides.push(copy);count++;if(!focus||s.id===selected)focus=copy.id;
 }
 if(slides.length>1000)throw Error('This would exceed 1,000 slides. Create teaching space for individual slides instead.');
 return{project:count?{...p,slides}:p,focus:focus||selected,count};
}

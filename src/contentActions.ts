import {blankSlide,uid,type Element,type Project,type Slide,type TemplateSet} from './model';
import {contentUnits} from './bilingualContent';
import {theoryContent,paginateTheory} from './theory';
import {autoFlowAsIs} from './asIsContent';
import {keepObjects} from './passageFlow';
import {anchorItem,imagesWithAnchors} from './importedImageLayout';
import {fitSlideText} from './autoFitText';
import {fixedSlot} from './classSlides';
import {collapseMCQFlows} from './mcqFlow';

export function canShiftContent(s:Slide,e?:Element){return !!e&&!s.locked&&!fixedSlot(s)&&!s.lockedElements.includes(e.editId||e.id)&&(!!e.textBox||e.kind==='image'&&!!s.images?.some(i=>i.id===e.id)||/^(body|question|option-|passage|theory-item-|theory-title)/.test(e.id));}
export function selectedContentText(s:Slide,e:Element){return s.preserveSource&&e.contentIndex!==undefined?contentUnits(s.edits.body??s.text)[e.contentIndex]||'':e.editText??s.edits[e.editId||e.id]??e.text??'';}
export function editSelectedContent(s:Slide,e:Element,text:string):Slide{
 const parts=s.preserveSource?contentUnits(s.edits.body??s.text):s.theory?theoryContent(s):[],local=e.contentIndex??Number((e.editId||e.id).match(/^theory-item-(\d+)/)?.[1]??-1);
 // Preserve the association when the teacher rewrites the words used as an image anchor.
 const images=local>=0?s.images?.map(image=>image.contentAnchor&&anchorItem(image.contentAnchor,parts)===local?{...image,contentAnchor:text}:image):s.images;
 if(s.preserveSource&&e.contentIndex!==undefined){parts[e.contentIndex]=text;return{...s,images,edits:{...s.edits,body:parts.join('\n\n')}};}
 return{...s,images,edits:{...s.edits,[e.editId||e.id]:text}};
}
function bare(s:Slide):Slide{return{...s,asIsFlow:undefined,theoryFlow:undefined,theoryLanguages:undefined,passageFlow:undefined,mcqFlow:undefined,languages:undefined,mcqContext:undefined,continuation:undefined,edits:Object.fromEntries(Object.entries(s.edits).filter(([key])=>key==='heading'))};}
function empty(s:Slide):Slide{return{...bare(s),layout:'blank',theory:undefined,preserveSource:false,text:'',blocks:[],sourceIds:[],images:[],textBoxes:[],image:undefined,name:'Teaching slide'};}
const flowId=(s:Slide)=>s.theoryFlow?.id||s.asIsFlow?.id||(s.passageFlow?.role==='passage'?s.passageFlow.groupId:undefined);

export function canShiftPrevious(p:Project,slideId:string,e?:Element){const at=p.slides.findIndex(s=>s.id===slideId),previous=p.slides[at-1];return at>0&&!!previous&&!previous.locked&&!previous.lockedElements.length&&!fixedSlot(previous)&&canShiftContent(p.slides[at],e);}
/** Move just the selected pair/object, keeping explicit slide boundaries after the move. */
export function shiftContentToPrevious(p:Project,slideId:string,e:Element,t:TemplateSet):{project:Project;focus:string}{
 if(!canShiftPrevious(p,slideId,e))return{project:p,focus:slideId};
 const at=p.slides.findIndex(s=>s.id===slideId),s=p.slides[at],previous=p.slides[at-1];
 if(s.mcqFlow){const collapsed=collapseMCQFlows(p);return shiftContentToPrevious(collapsed,s.mcqFlow.id,e,t);}
 if(s.layout==='mcq'){
  const slides=[...p.slides];slides.splice(at,1);slides.splice(at-1,0,s);return{project:{...p,slides},focus:s.id};
 }
 const affected=new Set([flowId(s),flowId(previous)].filter(Boolean));
 if(p.slides.some(page=>affected.has(flowId(page))&&(page.locked||page.lockedElements.length)))throw Error('Unlock the continued content before moving it.');
 // Materialize displayed edits before severing a continued source chain.
 const materialize=(page:Slide)=>{const text=page.theory?theoryContent(page).join('\n\n'):page.edits.body??page.text;return{...bare(page),text,theory:page.theory?{title:page.edits['theory-title']??page.theory.title}:undefined,...(page.preserveSource?{asIsFlow:{id:page.id,text,start:0,end:text.length,rendered:text}}:{})};};
 const slides=p.slides.map(page=>page===s||page===previous||affected.has(flowId(page))?materialize(page):page);
 let from=slides[at],to=slides[at-1];
 if(e.kind==='image'||e.textBox){
  if(e.textBox){to={...to,textBoxes:[...(to.textBoxes||[]),e.textBox]};from={...from,textBoxes:from.textBoxes?.filter(b=>b.id!==e.textBox!.id)};}
  else{const picture=from.images?.find(i=>i.id===e.id);if(picture)to={...to,images:[...(to.images||[]),picture]};from={...from,images:from.images?.filter(i=>i.id!==e.id)};}
 }else{
  const items=from.theory?theoryContent(from):contentUnits(from.text),local=from.theory?Number((e.editId||e.id).match(/^theory-item-(\d+)/)?.[1]||0):e.contentIndex??Number(e.id.match(/-row-(\d+)/)?.[1]||0),value=items[local];if(value===undefined)return{project:p,focus:slideId};
  const moving=imagesWithAnchors(p,from).filter(image=>image.contentAnchor?anchorItem(image.contentAnchor,items)===local:image.contentItem===local);
  from={...from,text:items.filter((_,i)=>i!==local).join('\n\n'),images:from.images?.filter(image=>!moving.some(v=>v.id===image.id))};
  // Preserve one MCQ per slide when the preceding page is a question.
  if(to.layout==='mcq'){to={...empty(from),id:uid(),layout:from.layout,theory:from.theory,preserveSource:from.preserveSource};slides.splice(at,0,to);}
  to={...to,layout:to.layout==='blank'?from.layout:to.layout,theory:to.layout==='blank'?from.theory:to.theory,preserveSource:to.preserveSource||from.preserveSource,text:[to.text,value].filter(Boolean).join('\n\n'),images:[...(to.images||[]),...moving.map(image=>({...image,contentItem:undefined}))]};
 }
 const pack=(page:Slide):Slide[]=>{if(!page.text.trim()&&!page.theory?.title)return[{...empty(page),images:page.images,textBoxes:page.textBoxes}];page=fitSlideText(p,page,t);if(page.theory)return paginateTheory(p,page);if(page.preserveSource||page.layout==='steps'){page={...page,preserveSource:true,asIsFlow:{id:page.id,text:page.text,start:0,end:page.text.length,rendered:page.text}};return autoFlowAsIs({...p,slides:[page]}).slides;}return[page];};
 const result=slides.flatMap(page=>page.id===s.id?pack(from):page.id===to.id?pack(to):page);
 return{project:{...p,slides:result},focus:to.id};
}

/** Explicit break: selected paragraph/pair and following content start a new independent flow. */
export function shiftContentToNext(p:Project,slideId:string,e:Element,t:TemplateSet):{project:Project;focus:string}{
 const at=p.slides.findIndex(s=>s.id===slideId),s=p.slides[at];if(!s||!canShiftContent(s,e))return{project:p,focus:slideId};
 if(s.mcqFlow){const collapsed=collapseMCQFlows(p),question=collapsed.slides.find(page=>page.id===s.mcqFlow!.id);if(!question||question.mcqFlow)throw Error('Unlock the continued question before moving it.');return shiftContentToNext(collapsed,question.id,e,t);}
 if(e.textBox||e.kind==='image'){
  const next={...empty(s),id:uid(),name:e.textBox?'Text':'Image',textBoxes:e.textBox?[e.textBox]:[],images:e.kind==='image'?(s.images||[]).filter(i=>i.id===e.id):[]};
  const current={...s,images:e.kind==='image'?s.images?.filter(i=>i.id!==e.id):s.images,textBoxes:e.textBox?s.textBoxes?.filter(b=>b.id!==e.textBox!.id):s.textBoxes};
  return{project:{...p,slides:[...p.slides.slice(0,at),current,next,...p.slides.slice(at+1)]},focus:next.id};
 }
 // A question and its options/answer form one unit, never an orphan option slide.
 if(s.layout==='mcq'||s.mcqFlow){const next={...s,id:uid()};return{project:{...p,slides:[...p.slides.slice(0,at),empty(s),next,...p.slides.slice(at+1)]},focus:next.id};}
 const group=flowId(s);let start=at,end=at+1;
 if(group){while(start>0&&flowId(p.slides[start-1])===group)start--;while(end<p.slides.length&&flowId(p.slides[end])===group)end++;}
 const pages=p.slides.slice(start,end);if(pages.some(v=>v.locked||v.lockedElements.length))throw Error('Unlock the continued content before moving it.');
 const theory=!!s.theory,parts=pages.map(page=>theory?theoryContent(page):contentUnits(page.edits.body??page.text)),items=parts.flat(),pageIndex=at-start,offset=parts.slice(0,pageIndex).flat().length;
 const local=theory?Number((e.editId||e.id).match(/^theory-item-(\d+)/)?.[1]||0):e.contentIndex??Number(e.id.match(/-row-(\d+)/)?.[1]||0),cut=offset+Math.min(local,parts[pageIndex].length);
 const pictures=pages.flatMap((page,i)=>imagesWithAnchors(p,page).map(image=>({image,index:image.contentAnchor?anchorItem(image.contentAnchor,items):parts.slice(0,i).flat().length}))),splitImages=(right:boolean)=>pictures.filter(v=>right?v.index>=cut:v.index<cut).map(v=>({...v.image,contentItem:Math.max(0,v.index-(right?cut:0))}));
 const merged=keepObjects(bare(pages[0]),pages.slice(1).map(bare));
 const build=(values:string[],right:boolean):Slide[]=>{
  const id=right?uid():pages[0].id;
  let seed:Slide={...merged,id,images:splitImages(right),text:values.join('\n\n'),textBoxes:right?[]:merged.textBoxes,image:right?undefined:merged.image,notes:right?'':merged.notes,name:right?s.name:merged.name};
  if(!values.length)return[{...empty(seed),images:seed.images,textBoxes:seed.textBoxes}];
  seed=fitSlideText(p,seed,t);
  if(theory)return paginateTheory(p,seed);
  seed={...seed,layout:'steps',preserveSource:true,asIsFlow:{id,text:seed.text,start:0,end:seed.text.length,rendered:seed.text}};
  return autoFlowAsIs({...p,slides:[seed]}).slides;
 };
 const left=build(items.slice(0,cut),false),right=build(items.slice(cut),true);
 return{project:{...p,slides:[...p.slides.slice(0,start),...left,...right,...p.slides.slice(end)]},focus:right[0].id};
}

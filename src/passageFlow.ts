import {arrangeImportedImages,imagesWithAnchors} from './importedImageLayout';
import {translationRows,type TranslationRow} from './translationRows';
import {bilingualPair} from './questionOrder';
import {LANGUAGE_COLUMN_GAP} from './contentPlacement';
import {imageObstacles,wrapImageText} from './imageTextFlow';
import {splitAlignedPair,splitFittingText} from './fitContent';
import {blankSlide,type Project,type Slide,type TemplateSet,type TextStyle} from './model';
import {contentGeometry,contentFlowGeometry,contentFlowAreas,splitText,wrap} from './parser';
import {resolveSlide} from './layout';
import {hasLanguageFonts} from './languageFonts';
import {extractMCQs} from './mcq';
import type {MCQContext,PassageMode} from './mcqContext';
import {normalizeProse} from './proseText';

export type PassageFlow={groupId:string;context:MCQContext;mode:PassageMode;role:'passage'|'question';start:number;end:number;rendered:string;signature?:string};
const compact=(text:string)=>text.replace(/\s+/g,' ').trim();
const styleOf=(p:Project,s:Slide):TextStyle=>{const st={...p.style,...s.style};return{...st,bold:st.bold||(!hasLanguageFonts(st)&&['Kokila','Mangal','Aptos'].includes(st.font))};};
const withoutPassage=(s:Slide):Slide=>{const edits={...s.edits};delete edits.passage;return{...s,mcqContext:undefined,edits};};
const newPage=(q:Slide):Slide=>({...blankSlide(q.templateIndex),layout:'steps',name:'Passage',style:{...q.style,bullets:false},theme:q.theme?{...q.theme}:undefined,reserve:q.reserve,reserveWidth:q.reserveWidth,workSpace:q.workSpace});
function signature(p:Project,page:Slide,q:Slide,pages:Slide[]=[page]){
 const bare=withoutPassage(q);
 return JSON.stringify([6,styleOf(p,page),contentFlowAreas(p,pages),pages.map(imageObstacles),styleOf(p,bare),contentGeometry(p,bare),imageObstacles(bare),bare.text,bare.blocks,bare.edits,bare.optionsMode]);
}

/** Re-use slide objects and retain added objects when continuation pages disappear. */
export function keepObjects(target:Slide,removed:Slide[]):Slide{
 let out={...target,edits:{...target.edits},images:[...(target.images||[])],textBoxes:[...(target.textBoxes||[])]};
 for(const page of removed){
  for(const box of page.textBoxes||[])if(!out.textBoxes.some(b=>b.id===box.id))out.textBoxes.push(box);
  for(const image of page.images||[])if(!out.images.some(b=>b.id===image.id))out.images.push(image);
  if(page.image&&page.image!==out.image){
   if(!out.image){out.image=page.image;out.imagePlacement=page.imagePlacement;}
   else if(page.imagePlacement)out.images.push({id:'image-flow-'+page.id,assetId:page.image,placement:page.imagePlacement});
  }
  if(page.notes&&!out.notes.includes(page.notes))out.notes=[out.notes,page.notes].filter(Boolean).join('\n\n');
  if(page.timer&&!out.timer)out.timer=page.timer;
  for(const [id,text] of Object.entries(page.edits))if(id!=='body'&&id!=='passage'&&out.edits[id]===undefined)out.edits[id]=text;
  out.layerOrder=[...new Set([...(out.layerOrder||[]),...(page.layerOrder||[])])];
 }
 return out;
}

function renderGroup(p:Project,members:Slide[],templates:TemplateSet):Slide[]{
 const q=members.find(s=>s.passageFlow?.role==='question');if(!q)return members;
 // Reordering/deleting/duplicating an individual slide must never recreate deleted
 // content or discard a second question. Reflow only an intact, contiguous chain.
 if(members.filter(s=>s.passageFlow?.role==='question').length!==1||members.at(-1)!==q)return members;
 if(members.every(s=>s.passageFlow?.signature)){
  let offset=0;for(const s of members){const f=s.passageFlow!;if(f.start!==offset)return members;offset=f.end;}
  if(offset!==q.passageFlow!.context.text.length)return members;
 }
 if(members.some(s=>s.locked||s.lockedElements.length))return members;
 const flow=q.passageFlow!,pages=members.filter(s=>s.passageFlow?.role==='passage'),base=pages[0]||newPage(q);
 let context=flow.context;
 // Store edits in the full passage, using the previous split offsets. No fragment is lost on resize.
 const edits=members.flatMap(s=>{
  const f=s.passageFlow!,value=f.role==='passage'?(s.edits.body??s.text):(s.edits.passage??s.mcqContext?.text??'');
  if(value===f.rendered)return[];
  const original=context.text.slice(f.start,f.end),leading=original.match(/^\s*/)?.[0]||'',trailing=original.match(/\s*$/)?.[0]||'';
  return[{start:f.start,end:f.end,value:leading+value.trim()+trailing}];
 }).sort((a,b)=>b.start-a.start);
 for(const edit of edits)context={...context,text:context.text.slice(0,edit.start)+edit.value+context.text.slice(edit.end)};
 let cached=!edits.length&&context.languages?.renderedText===context.text?context.languages:undefined;
 const pair=bilingualPair(context.text);if(!cached&&pair)cached={...pair,renderedText:context.text};
 let text=context.text;
 if(cached?.hi&&cached.en&&p.languageMode==='both'){
  const order=styleOf(p,base).questionLanguageOrder;
  if(order==='en-first'||order==='hi-first')text=(order==='en-first'?[cached.en,cached.hi]:[cached.hi,cached.en]).join('\n\n');
 }
 text=normalizeProse(text);context={...context,text,languages:cached?{...cached,renderedText:text}:undefined};
 const stamp=signature(p,base,q,pages.length?pages:[base]);
 if(!edits.length&&members.every(s=>s.passageFlow?.signature===stamp))return members;
 const st=styleOf(p,base),g=contentFlowGeometry(p,pages.length?pages:[base]),capacity=Math.max(1,Math.floor((g.h-4)/(st.size*2*st.lineHeight)));
 if(g.w<320||g.h<st.size*2*st.lineHeight)throw Error('Leave more teaching space beside the image, or reduce its size.');
 // Greedy, full-height pages. Keep source whitespace rather than freezing visual line breaks.
 const pictureMap=new Map<string,NonNullable<Slide['images']>[number]>();for(const page of members)for(const image of imagesWithAnchors(p,page).filter(image=>image.wrapText)){if(!pictureMap.has(image.id))pictureMap.set(image.id,{...image,contentAnchor:image.contentAnchor||(page.passageFlow?.role==='passage'?page.text:page.mcqContext?.text||'').trim().split(/\s+/).slice(0,6).join(' ')});}const pictures=[...pictureMap.values()],placed=new Set<string>();
 const normalized=(value:string)=>value.replace(/\s+/g,' ').toLowerCase(),relevant=(value:string)=>pictures.filter(image=>{const needle=normalized(image.contentAnchor||'').split(' ').slice(0,5).join(' ');return !needle||normalized(value).includes(needle);});
 const pageAt=(i:number,value:string)=>arrangeImportedImages(p,{...(pages[i]||{...base,edits:{},passageFlow:undefined}),images:[...((pages[i]||base).images||[]).filter(image=>!image.wrapText),...relevant(value)]});
 let parts=context.text.trim()?splitFittingText(context.text,(text,i)=>{const page=pageAt(i,text),g=contentGeometry(p,page);const obstacles=imageObstacles(page);return obstacles.length?wrapImageText({id:'body',kind:'text',...g,...st,text},obstacles,g.y+g.h-4).end===text.length:wrap(text.trim(),g.w,st.size,st.font,st.bold,st).length*st.size*2*st.lineHeight<=g.h-4;}):[];
 if(st.contentPlacement==='side-by-side'&&cached?.hi&&cached.en){
  const render=(hi:string,en:string)=>(st.questionLanguageOrder==='en-first'?[en,hi]:[hi,en]).filter(Boolean).join('\n\n');
  const aligned=splitAlignedPair(cached.hi,cached.en,(hi,en,i)=>{const page=pageAt(i,hi+' '+en),trial={...page,pairedColumns:true,layout:'steps' as const,text:render(hi,en),edits:{},passageFlow:undefined};return !resolveSlide(p,trial,templates,0).warnings.some(w=>/overflow|exceed/i.test(w));});
  parts=aligned.map(row=>render(row.hi,row.en)+'\n\n');
  const text=parts.join('');context={...context,text,languages:{...cached,renderedText:text}};
 }
 let tail='';const bare=withoutPassage(q);
 if(flow.mode==='repeat'&&parts.length){
  const qs=styleOf(p,bare),qg=contentGeometry(p,bare),elements=resolveSlide(p,bare,templates,0).elements.filter(e=>e.id==='question'||e.id.startsWith('option-'));
  const used=Math.max(qg.y,...elements.map(e=>e.y+e.h))-qg.y,last=parts.at(-1)!;
  const required=wrap(last.trim(),qg.w,qs.size,qs.font,qs.bold,qs).length*qs.size*2*qs.lineHeight;
  if(required+28+used<=qg.h&&!resolveSlide(p,{...bare,mcqContext:{...context,text:last.trim()}},templates,0).warnings.some(w=>/overflow|exceed/i.test(w)))tail=parts.pop()!;
 }
 let offset=0;
 const metadata=(role:PassageFlow['role'],raw:string):PassageFlow=>{const start=offset;offset+=raw.length;return{groupId:flow.groupId,context,mode:flow.mode,role,start,end:offset,rendered:raw.trim(),signature:stamp};};
 const next=parts.map((raw,i)=>{
  const planned=pageAt(i,raw),page={...planned,images:planned.images?.filter(image=>!placed.has(image.id))};page.images?.forEach(image=>placed.add(image.id));
  const passageFlow=metadata('passage',raw),text=passageFlow.rendered,edits={...page.edits};delete edits.body;
  return{...page,pairedColumns:st.contentPlacement==='side-by-side'&&!!cached?.hi&&!!cached.en,id:pages[i]?.id||flow.groupId+'-page-'+i,name:parts.length>1?'Passage · '+(i+1)+'/'+parts.length:'Passage',continuation:i?'Passage · '+(i+1)+'/'+parts.length:undefined,layout:'steps' as const,style:{...page.style,bullets:false},text,blocks:[{id:context.id,kind:'text' as const,text,answer:'',group:0}],sourceIds:[context.id],edits,passageFlow};
 });
 const question=arrangeImportedImages(p,{...bare,images:[...(bare.images||[]).filter(image=>!image.wrapText),...relevant(tail).filter(image=>!placed.has(image.id))],passageFlow:metadata('question',tail),mcqContext:tail.trim()?{...context,text:tail.trim()}:undefined});
 const result:Slide[]=[...next,question];
 if(pages.length>next.length){const at=Math.max(0,next.length-1);result[at]=keepObjects(result[at],pages.slice(next.length).map(s=>({...s,images:[]})));}
 // Newly-created continuations use the same geometry; record the resulting fingerprint.
 const finalPages=result.filter(s=>s.passageFlow?.role==='passage'),finalStamp=signature(p,finalPages[0]||newPage(question),question,finalPages.length?finalPages:[newPage(question)]);
 return result.map(s=>({...s,passageFlow:{...s.passageFlow!,signature:finalStamp}}));
}

export function createPassageGroup(p:Project,q:Slide,context:MCQContext,mode:PassageMode,templates:TemplateSet):Slide[]{
 const passageFlow:PassageFlow={groupId:'flow-'+q.id,context,mode,role:'question',start:context.text.length,end:context.text.length,rendered:''};
 return renderGroup(p,[{...q,passageFlow}],templates);
}

/** Upgrade previously split decks from their retained source, leaving question edits/answers intact. */
function upgradePassages(p:Project):Project{
 if(!['mcq-only','mcq-paragraphs'].includes(p.contentMode||'')||!p.slides.some(s=>s.layout==='mcq'&&s.mcqOnly&&!s.passageFlow))return p;
 if(p.contentMode==='mcq-only'&&!p.slides.some(s=>s.mcqContext||s.passageFlow||(s.layout==='steps'&&/^Passage/.test(s.name))))return p;
 const questions=extractMCQs(p.source).questions,seen=new Set<string>(),slides=[...p.slides];let changed=false;
 for(let i=0;i<slides.length;i++){
  const q=slides[i];if(q.layout!=='mcq'||!q.mcqOnly)continue;
  const source=questions.find(item=>q.sourceIds.includes(item.id));if(!source?.context)continue;
  const context=source.context,mode=p.mcqPassageMode||'repeat';
  if(q.passageFlow){seen.add(context.id);continue;}
  if(mode==='before'&&seen.has(context.id))continue;seen.add(context.id);
  let start=i;while(start>0&&!slides[start-1].passageFlow&&slides[start-1].layout==='steps'&&/^Passage(?:\s|$)/.test(slides[start-1].name))start--;
  const members=slides.slice(start,i+1);
  if(members.some(s=>s.locked||s.lockedElements.length))continue;
  const visible=members.map(s=>s===q?(s.edits.passage??s.mcqContext?.text??''):(s.edits.body??s.text));
  const joined=visible.filter(Boolean).join('\n'),normalized=compact(joined);
  // Preserve manual text changes; otherwise restore the complete source, including directions.
  const full=normalized&&!compact(context.text).includes(normalized)?{...context,text:joined}:context;
  let offset=0;
  members.forEach((s,j)=>{const text=visible[j],position=text?full.text.indexOf(text,offset):-1;const from=position>=0?position:offset;offset=Math.min(full.text.length,from+text.length);slides[start+j]={...s,passageFlow:{groupId:'flow-'+q.id,context:full,mode,role:s===q?'question':'passage',start:from,end:offset,rendered:text}};});
  changed=true;
 }
 return changed?{...p,slides}:p;
}

export function autoFlowPassages(project:Project,templates:TemplateSet):Project{
 const p=upgradePassages(project),slides:Slide[]=[];let changed=p!==project;
 for(let i=0;i<p.slides.length;){
  const s=p.slides[i],id=s.passageFlow?.groupId;if(!id){slides.push(s);i++;continue;}
  const members:Slide[]=[];while(i<p.slides.length&&p.slides[i].passageFlow?.groupId===id)members.push(p.slides[i++]);
  const next=renderGroup(p,members,templates);changed||=next!==members;slides.push(...next);
 }
 return changed?{...p,slides}:p;
}

const flowStyleKeys:(keyof TextStyle)[]=['size','font','bold','hindiFont','englishFont','lineHeight','optionSize','questionGap','optionGap','questionLanguageOrder','contentPlacement'];
/** A continued passage is one text flow. Selected changes affect that flow only. */
export function styleWithPassageFlow(p:Project,selected:string,all:boolean,changes:Partial<TextStyle>):Project{
 const group=p.slides.find(s=>s.id===selected)?.passageFlow?.groupId;
 const mcqGroup=p.slides.find(s=>s.id===selected)?.mcqFlow?.id;
 const rawGroup=p.slides.find(s=>s.id===selected)?.asIsFlow?.id;
 const theoryGroup=p.slides.find(s=>s.id===selected)?.theoryFlow?.id||p.slides.find(s=>s.id===selected)?.theoryLanguages?.groupId;
 const shared=Object.fromEntries(Object.entries(changes).filter(([key])=>flowStyleKeys.includes(key as keyof TextStyle)));
 return{...p,style:all?{...p.style,...changes}:p.style,slides:p.slides.map(s=>{
  const patch=all||s.id===selected?changes:(group&&s.passageFlow?.groupId===group)||(rawGroup&&s.asIsFlow?.id===rawGroup)||(mcqGroup&&s.mcqFlow?.id===mcqGroup)||(theoryGroup&&(s.theoryFlow?.id===theoryGroup||s.theoryLanguages?.groupId===theoryGroup))?shared:{};
  return Object.keys(patch).length?{...s,style:{...s.style,...patch}}:s;
 })};
}

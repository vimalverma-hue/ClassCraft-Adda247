import type {Project,Slide,TemplateSet} from './model';
import {contentGeometry,optionLine,splitText} from './parser';
import {resolveSlide} from './layout';
import {questionPrefix} from './labelColour';
import {autoFlowPassages,keepObjects} from './passageFlow';
import {hasLanguageFonts} from './languageFonts';
import {splitFittingText} from './fitContent';

type Field={index:number;start:number;end:number;rendered:string;prefix?:string};
export type MCQFlow={id:string;part:number;count:number;name?:string;question:string;options:string[];correctOption?:number;fields:Record<string,Field>;syntheticQuestion?:boolean};
const contentEdit=(key:string)=>key==='body'||key==='question'||key.startsWith('option-');
function visible(s:Slide){
 const lines=(s.edits.body??(s.text||s.blocks.map(b=>b.text).join('\n'))).split('\n'),at=lines.findIndex(line=>optionLine.test(line)),options:string[]=[];
 if(at<0)return;
 for(const line of lines.slice(at)){if(optionLine.test(line)||!options.length)options.push(line);else options[options.length-1]+='\n'+line;}
 return{question:s.edits.question??lines.slice(0,at).join('\n'),options:options.map((text,i)=>s.edits['option-'+i]??text)};
}
/** Reconstitute a logical MCQ before translation/reflow, including edits to its continuations. */
export function collapseMCQFlows(p:Project):Project{
 const slides:Slide[]=[];let changed=false;
 for(let i=0;i<p.slides.length;){
  const first=p.slides[i],flow=first.mcqFlow;if(!flow){slides.push(first);i++;continue;}
  const members:Slide[]=[];while(i<p.slides.length&&p.slides[i].mcqFlow?.id===flow.id)members.push(p.slides[i++]);
  if(members.length!==flow.count||members.some((s,j)=>s.mcqFlow?.part!==j||s.locked||s.lockedElements.length)){slides.push(...members);continue;}
  const values=[flow.question,...flow.options],changes=new Map<number,{start:number;end:number;text:string}[]>();let correctOption=flow.correctOption;
  for(const s of members){const optionFields=Object.entries(s.mcqFlow!.fields).filter(([key])=>key.startsWith('option-'));const expected=optionFields.findIndex(([,f])=>f.index-1===flow.correctOption),current=s.correctOption??-1;if(current!==expected)correctOption=current<0?undefined:s.mcqFlow!.fields['option-'+current]?.index-1;}
  for(const s of members)for(const [key,f] of Object.entries(s.mcqFlow!.fields)){
   const current=visible(s),value=s.edits[key]??(key==='body'?s.text:key==='question'?current?.question:current?.options[Number(key.slice(7))])??f.rendered;if(value===f.rendered)continue;
   const old=values[f.index].slice(f.start,f.end),text=f.prefix&&value.startsWith(f.prefix)?value.slice(f.prefix.length):value;
   const edit={start:f.start,end:f.end,text:(old.match(/^\s*/)?.[0]||'')+text.trim()+(old.match(/\s*$/)?.[0]||'')};
   changes.set(f.index,[...(changes.get(f.index)||[]),edit]);
  }
  for(const [index,edits] of changes)for(const edit of edits.sort((a,b)=>b.start-a.start))values[index]=values[index].slice(0,edit.start)+edit.text+values[index].slice(edit.end);
  const main=members.find(s=>s.id===flow.id)||members.at(-1)!;
  const text=values.join('\n'),edits=Object.fromEntries(Object.entries(main.edits).filter(([key])=>!contentEdit(key)));
  const merged=keepObjects({...main,id:flow.id,name:flow.name??main.name,layout:'mcq',mcqFlow:undefined,continuation:undefined,text,edits,correctOption,blocks:main.blocks.map(b=>({...b,text}))},members.filter(s=>s!==main));
  merged.edits=Object.fromEntries(Object.entries(merged.edits).filter(([key])=>!contentEdit(key)));slides.push(merged);changed=true;
 }
 return changed?{...p,slides}:p;
}
function fits(p:Project,s:Slide,t:TemplateSet){
 const r=resolveSlide(p,s,t,0),g=contentGeometry(p,s);
 return !r.warnings.some(w=>/overflow|exceed/i.test(w))&&r.elements.filter(e=>e.id==='question'||e.id==='body'||e.id.startsWith('option-')).every(e=>e.y+e.h<=g.y+g.h+1);
}
function pagesForMCQ(p:Project,s:Slide,t:TemplateSet):Slide[]{
 if(s.kind!=='teaching'||s.layout!=='mcq'||s.mcqFlow||s.locked||s.lockedElements.length||fits(p,s,t))return[s];
 const content=visible(s);if(!content)return[s];
 const style={...p.style,...s.style},g=contentGeometry(p,s),prefix=content.question.match(questionPrefix)?.[0].trim()||'Question',continued=prefix+' · continued';
 style.bold=style.bold||(!hasLanguageFonts(style)&&['Kokila','Mangal','Aptos'].includes(style.font));
 const cleaned={...s,mcqContext:undefined,style:{...s.style,contentPlacement:'stacked' as const},edits:Object.fromEntries(Object.entries(s.edits).filter(([key])=>!contentEdit(key)))};
 const chunks=splitFittingText(content.question,text=>fits(p,{...cleaned,layout:'steps',text,style:{...cleaned.style,bullets:false}},t));
 const pages:{slide:Slide;fields:Record<string,Field>;synthetic:boolean;indexes:number[]}[]=[];let offset=0;
 for(const raw of chunks.slice(0,-1)){
  const rendered=raw.trim(),page={...cleaned,layout:'steps' as const,text:rendered,style:{...cleaned.style,bullets:false}};
  if(!fits(p,page,t))throw Error('The teaching area is too small for this font. Reduce the font or reserved space.');
  pages.push({slide:page,fields:{body:{index:0,start:offset,end:offset+raw.length,rendered}},synthetic:false,indexes:[]});offset+=raw.length;
 }
 let question=(chunks.at(-1)||'').trim(),synthetic=false,options:string[]=[],indexes:number[]=[],fields:Record<string,Field>={question:{index:0,start:offset,end:content.question.length,rendered:question}};
 const candidate=(extra?:string)=>({...cleaned,text:[question,...options,...(extra?[extra]:[])].join('\n')});
 const flush=()=>{
  if(!question&&!options.length)return;
  const slide=candidate();
  if(!options.length){slide.layout='steps';fields={body:fields.question};}
  pages.push({slide,fields,synthetic,indexes});question=continued;synthetic=true;options=[];indexes=[];fields={};
 };
 // Prefer one intact option set over squeezing its first choice under a long stem.
 if(!fits(p,{...cleaned,text:[question,...content.options].join('\n')},t)&&fits(p,{...cleaned,text:[continued,...content.options].join('\n')},t))flush();
 for(const [index,full] of content.options.entries()){
  if(fits(p,candidate(full),t)){fields['option-'+options.length]={index:index+1,start:0,end:full.length,rendered:full};options.push(full);indexes.push(index);continue;}
  flush();
  if(fits(p,candidate(full),t)){fields['option-0']={index:index+1,start:0,end:full.length,rendered:full};options.push(full);indexes.push(index);continue;}
  // An unusually long option can continue too; retain its label and answer identity.
  const label=full.match(optionLine)?.[0]||'',tokens=full.slice(label.length).match(/\S+\s*|\s+/g)||[];let start=label.length,raw='';
  const addPart=()=>{const rendered=label+raw.trim();fields['option-0']={index:index+1,start,end:start+raw.length,rendered,prefix:label};options=[rendered];indexes=[index];start+=raw.length;raw='';};
  for(const token of tokens){
   if(raw&&!fits(p,candidate(label+(raw+token).trim()),t)){addPart();flush();}
   raw+=token;
   if(!fits(p,candidate(label+raw.trim()),t))throw Error('An option cannot fit in the available teaching space. Reduce the font or reserved space.');
  }
  if(raw)addPart();
 }
 if(options.length||!synthetic)flush();
 return pages.map((part,i)=>{
  const correct=s.correctOption===undefined?undefined:part.indexes.indexOf(s.correctOption);
  const mcqFlow:MCQFlow={id:s.id,part:i,count:pages.length,name:s.name,question:content.question,options:content.options,correctOption:s.correctOption,fields:part.fields,syntheticQuestion:part.synthetic};
  return{...part.slide,id:i===pages.length-1?s.id:s.id+'-content-'+i,name:s.name+(i?' · continued':''),continuation:i?prefix+' · '+(i+1)+'/'+pages.length:undefined,mcqFlow,correctOption:correct===undefined||correct<0?undefined:correct,passageFlow:i===pages.length-1?s.passageFlow:undefined,blocks:s.blocks.map(b=>({...b,text:part.slide.text})),...(i===pages.length-1?{}:{images:(s.images||[]).filter(image=>image.wrapText),image:undefined,textBoxes:[],notes:''})};
 });
}
/** The preview and export share the same saved continuation slides and text size. */
export function flowMCQContent(project:Project,templates:TemplateSet):Project{
 const collapsed=collapseMCQFlows(project),p=autoFlowPassages(collapsed,templates);
 const slides=p.slides.flatMap(s=>pagesForMCQ(p,s,templates));
 return slides.length===p.slides.length&&slides.every((s,i)=>s===p.slides[i])?p:{...p,slides};
}

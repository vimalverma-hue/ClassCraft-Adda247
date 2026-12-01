import type {Project,Slide} from './model';
import {paginateTheory,theoryLayout,theoryContent} from './theory';
import {theoryFlowSignature,joinFlowParts,flowLanes} from './theoryFlowData';
import {theoryLanguageEntries} from './theoryLanguages';
import {keepObjects} from './passageFlow';
import {imagesWithAnchors} from './importedImageLayout';
const title=(s:Slide)=>s.edits['theory-title']??s.theory?.title??'';
const isTheory=(s:Slide)=>!s.teachingSpace&&s.kind==='teaching'&&s.layout==='theory'&&!!s.theory;
/** Reconstitute a whole paragraph chain before repaginating in either direction. */
export function autoFlowTheory(p:Project):Project{
 const out:Slide[]=[];let changed=false;
 for(let i=0;i<p.slides.length;){
  const first=p.slides[i];if(!isTheory(first)||first.locked||first.lockedElements.length){out.push(first);i++;continue;}
  const f=first.theoryFlow;let pages=[first];
  if(f){
   while(i+pages.length<p.slides.length&&p.slides[i+pages.length].theoryFlow?.id===f.id)pages.push(p.slides[i+pages.length]);
   if(f.part!==0||pages.length!==f.count||pages.some((s,j)=>s.theoryFlow?.part!==j||s.locked||s.lockedElements.length)){for(const s of pages){if(!s.locked&&!s.lockedElements.length&&theoryLayout(p,s).warnings.length){out.push(...paginateTheory(p,{...s,theoryFlow:undefined,theoryLanguages:undefined}));changed=true;}else out.push(s);}i+=pages.length;continue;}
  }else{
   // Migrate older translated and generated continuation decks without merging unrelated topics.
   const cache=first.theoryLanguages;
   if(cache?.partIndex===0)while(pages.length<cache.partCount&&p.slides[i+pages.length]?.theoryLanguages?.groupId===cache.groupId)pages.push(p.slides[i+pages.length]);
   else while(p.slides[i+pages.length]?.id.startsWith(first.id+'-theory-'))pages.push(p.slides[i+pages.length]);
   if(pages.some(s=>s.locked||s.lockedElements.length)){out.push(...pages);i+=pages.length;continue;}
  }
  i+=pages.length;
  // A pairing repair is not a user edit. Read old keyed edits against their original
  // item indexes before rebuilding the complete chain with the new paragraph parser.
  const current=pages.map(s=>s.theoryFlow&&(s.edits.body??s.text)===s.theoryFlow.renderedItems.join('\n\n')?s.theoryFlow.renderedItems.map((v,k)=>s.edits['theory-item-'+k]??v):theoryContent(s)),edited=f&&pages.some((s,j)=>title(s)!==s.theoryFlow!.renderedTitle||JSON.stringify(current[j])!==JSON.stringify(s.theoryFlow!.renderedItems));
  if(f&&!edited&&f.signature===theoryFlowSignature(p,pages)){out.push(...pages);continue;}
  let heading=f?.title??title(first),items=f?[...f.items]:current.flat();
  if(f&&edited){
   const pieces=new Map<number,string[]>();pages.forEach((s,j)=>current[j].forEach((value,k)=>{const index=s.theoryFlow!.itemIndexes[k]??s.theoryFlow!.itemIndexes.at(-1)??0;pieces.set(index,[...(pieces.get(index)||[]),value]);}));
   items=items.map((item,index)=>{const affected=pages.some((s,j)=>s.theoryFlow!.itemIndexes.some((n,k)=>n===index&&(current[j].length!==s.theoryFlow!.renderedItems.length||current[j][k]!==s.theoryFlow!.renderedItems[k])));return affected?joinFlowParts(pieces.get(index)||[]):item;}).filter(Boolean);
   const changedHeading=pages.find(s=>title(s)!==s.theoryFlow!.renderedTitle);if(changedHeading)heading=title(changedHeading);
  }else if(!f&&first.theoryLanguages?.data){
   const entries=theoryLanguageEntries({...p,slides:pages}),lanes=current.flat().map(flowLanes),mode=lanes.some(v=>v.hi&&v.en)?'both':lanes.some(v=>v.hi)?'hi':'en';if(entries.length===1){const render=(pair:{hi?:string;en?:string})=>(mode==='both'?[pair.hi,pair.en]:[pair[mode]]).filter(Boolean).join('\n');heading=entries[0].data.title?render(entries[0].data.title):heading;items=entries[0].data.items.map(render);}
  }
  const withAnchors=pages.map(s=>({...s,images:imagesWithAnchors(p,s).map(image=>({...image,contentItem:image.contentItem??s.theoryFlow?.itemIndexes[0]??0}))}));
  let seed=keepObjects(withAnchors[0],withAnchors.slice(1));seed={...seed,text:items.join('\n\n'),theory:{title:heading},theoryFlow:f,theoryLanguages:edited?undefined:seed.theoryLanguages,edits:Object.fromEntries(Object.entries(seed.edits).filter(([key])=>key!=='body'&&!key.startsWith('theory-')))};
  const next=paginateTheory(p,seed);out.push(...next);changed=true;
 }
 return changed?{...p,slides:out}:p;
}

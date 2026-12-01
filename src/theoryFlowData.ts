import type {Project,Slide} from './model';
import {contentGeometry} from './parser';
import {pairedTheoryText} from './theoryAnalysis';

export type TheoryFlow={id:string;part:number;count:number;title:string;items:string[];itemIndexes:number[];renderedTitle:string;renderedItems:string[];signature:string};
export const flowLanes=(text:string)=>{const pair=pairedTheoryText(text);return pair.secondary?{hi:pair.primary,en:pair.secondary}:/[\u0900-\u097f]/.test(pair.primary)?{hi:pair.primary,en:''}:{hi:'',en:pair.primary};};
const compact=(text:string)=>text.replace(/\s+/g,'');
export const joinFlowParts=(parts:string[])=>{if(parts.length===1)return parts[0];const lanes=parts.map(flowLanes);return[lanes.map(v=>v.hi).filter(Boolean).join(' '),lanes.map(v=>v.en).filter(Boolean).join(' ')].filter(Boolean).join('\n');};
export function theoryFlowSignature(p:Project,pages:Slide[]){return JSON.stringify([4,...pages.map(s=>[{...p.style,...s.style},contentGeometry(p,s),s.images,s.image,s.imagePlacement,s.textBoxes,s.edits.heading,s.theme])]);}
export function trackTheoryPages(p:Project,seed:Slide,pages:Slide[],content:(s:Slide)=>string[]):Slide[]{
 const items=content(seed),title=seed.edits['theory-title']??seed.theory?.title??'',id=seed.theoryFlow?.id||seed.id,totals=items.map(flowLanes);let item=0,hi=0,en=0;
 const signature=theoryFlowSignature(p,pages);
 return pages.map((s,part)=>{const renderedItems=content(s),itemIndexes=renderedItems.map(value=>{const index=Math.min(item,Math.max(0,items.length-1)),lanes=flowLanes(value);hi+=compact(lanes.hi).length;en+=compact(lanes.en).length;const total=totals[index];if(total&&hi>=compact(total.hi).length&&en>=compact(total.en).length){item++;hi=0;en=0;}return index;});const renderedTitle=s.edits['theory-title']??s.theory?.title??'';return{...s,name:part===0&&seed.name?seed.name:s.name,...(seed.theoryLanguages?{theoryLanguages:{groupId:seed.theoryLanguages.groupId,partIndex:part,partCount:pages.length,renderedTitle,renderedItems,...(part===0?{data:seed.theoryLanguages.data}:{})}}:{}),theoryFlow:{id,part,count:pages.length,title,items,itemIndexes,renderedTitle,renderedItems,signature}};});
}

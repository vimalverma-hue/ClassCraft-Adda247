import {arrangeImportedImages} from './importedImageLayout';
import {blankSlide,uid,defaultContentTypography,type Project,type Slide,type TemplateSet} from './model';
import type {ImportedImage,DocumentImageRef} from './documentImages';
import {fixedSlot} from './classSlides';
export function importDocumentContent(p:Project,text:string,append:boolean,images:ImportedImage[]=[]):Project{
 const refs:DocumentImageRef[]=images.map(i=>({id:uid(),assetId:i.asset.id,anchor:i.anchor,sourceName:i.sourceName,page:i.page}));
 return{...p,sourceStyle:{...defaultContentTypography},source:append&&p.source.trim()&&text.trim()?p.source+'\n\n---\n\n'+text:append?p.source+text:text,documentImages:[...(append?p.documentImages||[]:[]),...refs],assets:{...p.assets,...Object.fromEntries(images.map(i=>[i.asset.id,i.asset]))}};
}
const normalized=(text:string)=>text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function score(anchor:string,s:Slide){
 const a=normalized(anchor),b=normalized([s.edits.body??s.text,s.theory?.title,...Object.values(s.edits)].filter(Boolean).join(' '));if(!a||!b)return 0;
 if(a.includes(b)||b.includes(a))return Math.min(a.length,b.length)+100;
 const words=a.split(' '),needles=words.slice(0,120).map((_,i)=>words.slice(i,i+5).join(' ')).filter(v=>v.length>=12);
 return needles.reduce((n,v)=>n+(b.includes(v)?v.length:0),0);
}
/** Compact pictures stay with their source content. Text uses the remaining teaching area. */
export function addDocumentImages(p:Project,_templates:TemplateSet):Project{
 if(!p.documentImages?.length)return p;let slides=[...p.slides],lastTarget:string|undefined;
 for(const ref of p.documentImages){
  const asset=p.assets[ref.assetId];if(!asset)continue;
  const id='image-import-'+ref.id;if(slides.some(s=>s.images?.some(i=>i.id===id)))continue;
  const candidates=slides.filter(s=>!fixedSlot(s)&&s.kind==='teaching'&&!s.locked),ranked=candidates.map(s=>({s,score:score(ref.anchor,s)})).sort((a,b)=>b.score-a.score);
  let match=ranked[0]?.score>0?ranked[0].s:candidates.find(s=>s.id===lastTarget)||candidates[0];
  if(!match){match={...blankSlide(p.theme.templateIndex),name:'Document images',timer:null};const end=slides.findIndex(s=>fixedSlot(s)==='closing');slides.splice(end<0?slides.length:end,0,match);}
  lastTarget=match.id;
  const image={id,assetId:asset.id,contentAnchor:ref.anchor,wrapText:true,autoPlacement:true,placement:{x:1440,y:160,w:400,h:240,fit:'contain' as const}};
  slides=slides.map(s=>s.id===match.id?{...s,images:[...(s.images||[]),image]}:s);
 }
 slides=slides.map(s=>arrangeImportedImages(p,s));
 return{...p,slides};
}

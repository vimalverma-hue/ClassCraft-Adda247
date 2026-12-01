import {asIsLayout,asIsPair} from './asIsLayout';
import {translationRows} from './translationRows';
import {splitAlignedPair,fittingPrefix} from './fitContent';
import {arrangeImportedImages,imagesWithAnchors} from './importedImageLayout';
import {blankSlide,type Project,type Slide} from './model';
import {contentGeometry} from './parser';
import {keepObjects} from './passageFlow';

export type AsIsFlow={id:string;text:string;start:number;end:number;rendered:string;signature?:string;languages?:{hi:string;en:string};renderedHi?:string;renderedEn?:string;part?:number;count?:number};
function paginate(p:Project,pages:Slide[]):Slide[]{
 if(pages.some(s=>s.locked||s.lockedElements.length))return pages;
 const first=pages[0],flow=first.asIsFlow!;let text=flow.text,offset=0;
 if(flow.languages){if(pages.length!==flow.count||pages.some((s,i)=>s.asIsFlow?.part!==i))return pages;}
 else{for(const s of pages){if(s.asIsFlow!.start!==offset)return pages;offset=s.asIsFlow!.end;}if(offset!==text.length)return pages;}
 const edits=pages.flatMap(s=>{const f=s.asIsFlow!,value=s.edits.body??s.text;return value===f.rendered?[]:[{...f,value}];}).reverse();
 let pair=flow.languages;
 if(pair&&edits.length){const hi:string[]=[],en:string[]=[];for(const s of pages){const f=s.asIsFlow!,value=s.edits.body??s.text,current=value===f.rendered?{hi:f.renderedHi||'',en:f.renderedEn||''}:asIsPair(value);if(!current){pair=undefined;text=pages.map(page=>page.edits.body??page.text).join('\n\n');break;}hi.push(current.hi);en.push(current.en);}if(pair){pair={hi:hi.join('\n\n'),en:en.join('\n\n')};text=pair.hi+'\n\n'+pair.en;}}
 if(!flow.languages)for(const edit of edits)text=text.slice(0,edit.start)+edit.value+text.slice(edit.end);
 const st={...p.style,...first.style},stamp=(items:Slide[])=>JSON.stringify([6,st,items.map(s=>[contentGeometry(p,s),s.images,s.imagePlacement])]),signature=stamp(pages);
 if(!edits.length&&pages.every(s=>s.asIsFlow?.signature===signature))return pages;
 const merged=keepObjects({...first,images:imagesWithAnchors(p,first)},pages.slice(1).map(s=>({...s,images:imagesWithAnchors(p,s)}))),pictures=merged.images||[],placed=new Set<string>();
 const normalized=(s:string)=>s.replace(/\s+/g,' ').toLowerCase();
 const anchors=new Map(pictures.map(image=>{const anchor=image.contentAnchor?.trim(),needle=anchor?normalized(anchor).split(' ').slice(0,5).join(' '):'',position=needle?normalized(text).indexOf(needle):-1,original=pages.find(s=>s.images?.some(i=>i.id===image.id));return[image.id,{needle,offset:position>=0?position:original?.asIsFlow?.start??0}];}));
 const make=(value:string,index:number,images= pictures,paired=false):Slide=>arrangeImportedImages(p,{...(pages[index]||{...first,id:flow.id+'-page-'+index,textBoxes:[],notes:'',image:undefined}),images,pairedColumns:paired,preserveSource:true,text:value,edits:Object.fromEntries(Object.entries((pages[index]||first).edits).filter(([key])=>key!=='body'))});
 const fits=(s:Slide)=>!asIsLayout(p,s).warnings.length;
 const result:Slide[]=[];const rendered:{hi:string;en:string}[]=[];
 pair=pair||asIsPair(text);
 if(st.contentPlacement==='side-by-side'&&pair){
  const render=(a:string,b:string)=>translationRows(a,b).map(row=>[row.hi,row.en].filter(Boolean).join('\n')).join('\n\n');
  const relevant=(value:string)=>pictures.filter(image=>{const a=anchors.get(image.id)!;return a.needle?normalized(value).includes(a.needle):true;});
  const chunks=splitAlignedPair(pair.hi,pair.en,(hi,en,index)=>fits(make(render(hi,en),index,relevant(hi+' '+en),true)));
  chunks.forEach((chunk,i)=>{const images=relevant(chunk.hi+' '+chunk.en).filter(image=>!placed.has(image.id));images.forEach(image=>placed.add(image.id));result.push(make(render(chunk.hi,chunk.en),i,images,true));rendered.push(chunk);});
 }else{
  let rest=text;offset=0;
  while(rest){const index=result.length,select=(value:string)=>pictures.filter(image=>{const anchor=anchors.get(image.id)!;return!placed.has(image.id)&&(anchor.needle?normalized(value).includes(anchor.needle):anchor.offset<offset+value.length);}),end=fittingPrefix(rest,value=>fits(make(value,index,select(value))));
   if(!end)throw Error('Leave more space around the image or reduce its size.');const value=rest.slice(0,end),images=select(value);images.forEach(image=>placed.add(image.id));result.push(make(value,index,images));offset+=end;rest=rest.slice(end);
  }
 }
 // Unmatched pictures still remain with this content, never discarded when pages merge.
 const missing=pictures.filter(image=>!placed.has(image.id));if(missing.length){const candidate=arrangeImportedImages(p,{...result[0],images:[...(result[0]?.images||[]),...missing]});if(fits(candidate))result[0]=candidate;else{const at=result.length-1;result[at]=make(result[at].text,at,[...(result[at].images||[]),...missing],!!pair&&st.contentPlacement==='side-by-side');if(!fits(result[at]))throw Error('Move or reduce the image to leave room for its text.');}}
 if(!result.length)result.push(make('',0,[]));
 // Keep non-flow objects when a continuation disappears, before the final geometry stamp.
 if(pages.length>result.length){const at=result.length-1,kept=keepObjects(result[at],pages.slice(result.length).map(s=>({...s,images:[]})));result[at]=kept;}
 const finalStamp=stamp(result);offset=0;
 return result.map((s,i)=>{const start=offset;offset+=s.text.length;return{...s,name:'As is · '+(i+1),blocks:[{id:flow.id,kind:'text' as const,text:s.text,answer:'',group:0}],sourceIds:[flow.id],asIsFlow:{id:flow.id,text,start,end:offset,rendered:s.text,signature:finalStamp,...(rendered.length?{languages:pair,renderedHi:rendered[i].hi,renderedEn:rendered[i].en,part:i,count:result.length}:{})}};});
}
/** Retain the complete source; headings, bullets and paired columns are display formatting. */
export function createAsIsSlides(p:Project,seed?:Slide):Project{
 if(!p.source.trim())throw Error('Paste or upload content first.');
 const base={...blankSlide(seed&&[2,3,4,5].includes(seed.templateIndex)?seed.templateIndex:p.theme.templateIndex),layout:'steps' as const,preserveSource:true,text:p.source,style:{...seed?.style,...p.sourceStyle,bullets:false},theme:seed?.theme?{...seed.theme}:undefined,reserve:seed?.reserve||'none' as const,reserveWidth:seed?.reserveWidth??440,workSpace:seed?.workSpace??0};
 const first:Slide={...base,asIsFlow:{id:base.id,text:p.source,start:0,end:p.source.length,rendered:p.source}};
 return{...p,sourceStyle:undefined,contentMode:'as-is',refinementMode:'as-is',slides:paginate(p,[first])};
}
export function autoFlowAsIs(p:Project):Project{
 const slides:Slide[]=[];let changed=false;
 for(let i=0;i<p.slides.length;){const s=p.slides[i];if(!s.asIsFlow){slides.push(s);i++;continue;}const pages:Slide[]=[];while(i<p.slides.length&&p.slides[i].asIsFlow?.id===s.asIsFlow.id)pages.push(p.slides[i++]);const next=paginate(p,pages);changed||=next!==pages;slides.push(...next);}
 return changed?{...p,slides}:p;
}

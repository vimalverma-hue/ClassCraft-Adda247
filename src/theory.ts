import {trackTheoryPages} from './theoryFlowData';
import {contentUnits} from './bilingualContent';
import {anchorItem,arrangeImportedImages,imagesWithAnchors} from './importedImageLayout';
import {translationRows} from './translationRows';
import {flowAroundImages,hasWrappingImages} from './imageTextFlow';
import {splitAlignedPair,splitFittingText} from './fitContent';
import {LANGUAGE_COLUMN_GAP,languageDivider} from './contentPlacement';
import {normalizeProse} from './proseText';
import {hasLanguageFonts,languageFontFields,type LanguageFonts} from './languageFonts';
import {theorySections,pairedTheoryText} from './theoryAnalysis';
export {theorySections,pairedTheoryText} from './theoryAnalysis';
import {blankSlide,type Project,type Slide,type Element,type SourceBlock} from './model';
import {parseContent,contentGeometry,wrap,splitText,paginateSlide} from './parser';
import {readableColour} from './colourContrast';

export type TheoryMode='theory-bullets'|'theory-paragraphs';
export function theoryContent(s:Slide){const text=s.edits.body??s.text;return contentUnits(text,true).map((v,i)=>s.edits['theory-item-'+i]??v.trim());}
export const THEORY_MIN_LINE_HEIGHT=1.2,THEORY_HEADING_LINE_HEIGHT=1.3,THEORY_DEFAULT_LANGUAGE_GAP=8;
const headingAfter=20;
export const theoryLanguageGap=(p:Project,s:Slide)=>Math.max(0,Math.min(48,({...p.style,...s.style}).translationGap??THEORY_DEFAULT_LANGUAGE_GAP));
function pairHeight(text:string,w:number,size:number,font:string,bold:boolean,lineHeight:number,gap:number,fonts:LanguageFonts&{contentPlacement?:string}={}){
 const pair=pairedTheoryText(text),side=fonts.contentPlacement==='side-by-side'&&!!pair.secondary,width=side?(w-LANGUAGE_COLUMN_GAP)/2:w;
 const primary=wrap(normalizeProse(pair.primary),width,size,font,bold,fonts).length*size*2*lineHeight,secondary=pair.secondary?wrap(normalizeProse(pair.secondary),width,size,font,bold,fonts).length*size*2*lineHeight:0;
 return side?translationRows(pair.primary,pair.secondary!).reduce((sum,row,i)=>sum+(i?8:0)+Math.max(wrap(normalizeProse(row.hi),width,size,font,bold,fonts).length,wrap(normalizeProse(row.en),width,size,font,bold,fonts).length)*size*2*lineHeight,0):primary+(secondary?gap+secondary:0);
}
export function theoryLayout(p:Project,s:Slide):{elements:Element[];warnings:string[]}{
 const st={...p.style,...s.style,lineHeight:Math.max(THEORY_MIN_LINE_HEIGHT,({...p.style,...s.style}).lineHeight)},t={...p.theme,...s.theme},g=contentGeometry(p,s),colour=st.color||t.textColor,bold=st.bold||(!hasLanguageFonts(st)&&['Kokila','Mangal','Aptos'].includes(st.font)),languageGap=theoryLanguageGap(p,s);
 const bg=t.mode==='original'?(t.variant==='dark'?'#191b1c':'#ffffff'):t.background,headingColour=st.headingColor?readableColour(st.headingColor,bg):colour,bulletColour=st.bulletColor||st.labelColor;
 const elements:Element[]=[],warnings:string[]=[];let y=g.y;
 const addPair=(id:string,text:string,x:number,w:number,size:number,weight:boolean,color:string,lineHeight:number)=>{
  const pair=pairedTheoryText(text);
  // Keep language element IDs stable while arranging each heading/point for display.
  const parts=pair.secondary?[{suffix:'',value:pair.primary},{suffix:'-en',value:pair.secondary}]:[{suffix:'',value:pair.primary}];
  if(st.questionLanguageOrder==='en-first'&&pair.secondary)parts.reverse();
  const full=parts.map(part=>part.value).join('\n');
  const add=(suffix:string,value:string)=>{value=normalizeProse(value);const lines=wrap(value,w,size,st.font,weight,st),h=lines.length*size*2*lineHeight;elements.push({id:id+suffix,kind:'text',text:value,lines,x,y,w,h,size,font:st.font,...languageFontFields(st),bold:weight,color,lineHeight,align:st.align,editable:true,editId:id,editText:full});y+=h;};
  if(st.contentPlacement==='side-by-side'&&(pair.secondary||s.pairedColumns)){
   const fullW=w,fullX=x,indent=fullX-g.x;w=(w-LANGUAGE_COLUMN_GAP-indent)/2;
   const rows=pair.secondary?(id==='theory-title'?[{hi:pair.primary,en:pair.secondary}]:translationRows(pair.primary,pair.secondary)):[/[\u0900-\u097f]/.test(pair.primary)?{hi:pair.primary,en:''}:{hi:'',en:pair.primary}];
   rows.forEach((row,rowIndex)=>{const startY=y;let bottom=y;const ordered=st.questionLanguageOrder==='en-first'?[{suffix:'-en',value:row.en},{suffix:'',value:row.hi}]:[{suffix:'',value:row.hi},{suffix:'-en',value:row.en}];
    ordered.forEach((part,i)=>{if(!part.value)return;y=startY;x=fullX+i*(w+LANGUAGE_COLUMN_GAP+indent);add(part.suffix+(rowIndex?'-row-'+rowIndex:''),part.value);bottom=Math.max(bottom,y);});y=bottom+(rowIndex<rows.length-1?8:0);
   });x=fullX;w=fullW;
  }else parts.forEach((part,i)=>{if(i)y+=languageGap;add(part.suffix,part.value);});
 };
 const title=s.edits['theory-title']??s.theory?.title??'';
 if(title){addPair('theory-title',title,g.x,g.w,st.titleSize,true,headingColour,THEORY_HEADING_LINE_HEIGHT);y+=headingAfter;}
 theoryContent(s).forEach((text,i)=>{
  const equation=/^\$\$?(.+?)\$\$?$/.exec(text),list=st.bullets&&!equation&&!/^\d+[.)]\s/.test(text),indent=list?42:0,w=g.w-indent;
  if(list&&st.contentPlacement==='side-by-side'&&pairedTheoryText(text).secondary)elements.push({id:'theory-bullet-'+i+'-en',kind:'text',text:'•',x:g.x+(g.w+LANGUAGE_COLUMN_GAP)/2,y,w:32,h:st.size*2*st.lineHeight,size:st.size,font:st.font,color:bulletColour?readableColour(bulletColour,bg):colour,lineHeight:st.lineHeight});
  if(list)elements.push({id:'theory-bullet-'+i,kind:'text',text:'•',x:g.x,y,w:32,h:st.size*2*st.lineHeight,size:st.size,font:st.font,color:bulletColour?readableColour(bulletColour,bg):colour,lineHeight:st.lineHeight});
  if(equation){elements.push({id:'theory-item-'+i,kind:'equation',text:equation[1],x:g.x,y,w,h:st.size*4,size:st.size,font:st.font,color:colour});y+=st.size*4;}
  else addPair('theory-item-'+i,text,g.x+indent,w,st.size,bold,colour,st.lineHeight);
  y+=Math.max(8,st.paragraphGap);
 });
 const bottom=y-(theoryContent(s).length?Math.max(8,st.paragraphGap):title?headingAfter:0);
 if(bottom>g.y+g.h+1)warnings.push('Theory content exceeds available height. Reflow / split this slide.');
 if(st.contentPlacement==='side-by-side'&&elements.some(e=>e.id.endsWith('-en')))elements.push(languageDivider(g.x,g.y,g.w,g.h,t.variant==='dark'));
 const flowed=flowAroundImages(elements,s);
 if(flowed.some(e=>e.imageFlow&&e.y+e.h>g.y+g.h+1))warnings.push('Theory content exceeds available height around the image.');
 return{elements:flowed,warnings};
}
function splitTheoryPair(text:string,w:number,height:number,st:Project['style'],languageGap:number):string[]{
 const lh=st.size*2*st.lineHeight,bold=st.bold||(!hasLanguageFonts(st)&&['Kokila','Mangal','Aptos'].includes(st.font)),pair=pairedTheoryText(text),measure=(value:string)=>pairHeight(value,w,st.size,st.font,bold,st.lineHeight,languageGap,st);
 if(measure(text)<=height)return[pair.secondary?pair.primary+'\n'+pair.secondary:pair.primary];
 if(!pair.secondary)return splitText(pair.primary,w,Math.max(1,Math.floor(height/lh)),{...st,bold}).map(v=>v.trim());
 if(st.contentPlacement==='side-by-side')return splitAlignedPair(pair.primary,pair.secondary,(hi,en)=>measure([hi,en].filter(Boolean).join('\n'))<=height).map(row=>[row.hi,row.en].filter(Boolean).join('\n'));

 const budget=Math.floor((height-languageGap)/lh);if(budget<2)throw Error('Not enough teaching space for Hindi and English at this font size. Reduce the reserved space or heading height.');
 const sentences=(value:string,lang:string)=>typeof Intl.Segmenter==='undefined'?[value]:[...new Intl.Segmenter(lang,{granularity:'sentence'}).segment(value)].map(s=>s.segment.trim()).filter(Boolean);
 const a=sentences(pair.primary,'hi'),b=sentences(pair.secondary,'en');
 if(a.length>1&&a.length===b.length){
  const result:string[]=[];let hi='',en='';
  for(let i=0;i<a.length;i++){const nextHi=[hi,a[i]].filter(Boolean).join(' '),nextEn=[en,b[i]].filter(Boolean).join(' ');if(hi&&measure(nextHi+'\n'+nextEn)>height){result.push(hi+'\n'+en);hi='';en='';}
   if(measure(a[i]+'\n'+b[i])>height){result.push(...splitTheoryPair(a[i]+'\n'+b[i],w,height,st,languageGap));}
   else{hi=[hi,a[i]].filter(Boolean).join(' ');en=[en,b[i]].filter(Boolean).join(' ');}
  }if(hi)result.push(hi+'\n'+en);return result;
 }
 // When sentence boundaries differ, preserve both full texts in paired continuations.
 let hi=pair.primary,en=pair.secondary;const result:string[]=[];
 while(hi||en){
  if(!hi||!en){result.push(...splitText(hi||en,w,Math.max(1,Math.floor(height/lh)),{...st,bold}).map(v=>v.trim()));break;}
  const hiLines=wrap(hi,w,st.size,st.font,bold,st).length,enLines=wrap(en,w,st.size,st.font,bold,st).length,hiBudget=Math.max(1,Math.min(budget-1,Math.round(budget*hiLines/(hiLines+enLines))));
  const h=splitText(hi,w,hiBudget,{...st,bold}),e=splitText(en,w,budget-hiBudget,{...st,bold});result.push(h[0].trim()+'\n'+e[0].trim());hi=h.slice(1).join('').trim();en=e.slice(1).join('').trim();
 }return result;
}
export function paginateTheory(p:Project,s:Slide):Slide[]{
 if(s.locked||s.lockedElements.length)return[s];
 return trackTheoryPages(p,s,paginateTheoryPages(p,s),theoryContent);
}
function paginateTheoryPages(p:Project,s:Slide):Slide[]{
 if(s.locked||s.lockedElements.length)return[s];
 if(hasWrappingImages(s)||({...p.style,...s.style}).contentPlacement==='side-by-side')return paginateFlowingTheory(p,s);
 const st={...p.style,...s.style,lineHeight:Math.max(THEORY_MIN_LINE_HEIGHT,({...p.style,...s.style}).lineHeight)},g=contentGeometry(p,s),languageGap=theoryLanguageGap(p,s),gap=Math.max(8,st.paragraphGap),lineHeight=st.size*2*st.lineHeight;
 if(g.w<100||g.h<lineHeight)throw Error('Not enough teaching space at this font size. Reduce the reserved space.');
 let title=s.edits['theory-title']??s.theory?.title??'';
 const items=theoryContent(s),titleHeight=title?pairHeight(title,g.w,st.titleSize,st.font,true,THEORY_HEADING_LINE_HEIGHT,languageGap,st)+headingAfter:0,minBody=items.some(v=>pairedTheoryText(v).secondary)?(st.contentPlacement==='side-by-side'?lineHeight:lineHeight*2+languageGap):lineHeight;
 const pages:{title:string;items:string[]}[]=[];
 if(titleHeight>g.h-(items.length?minBody:0)){
  for(const part of splitTheoryPair(title,g.w,g.h,{...st,size:st.titleSize,bold:true,lineHeight:THEORY_HEADING_LINE_HEIGHT},languageGap))pages.push({title:part,items:[]});title='';
 }
 const available=g.h-(title?titleHeight:0);let current:string[]=[],height=0;
 const heightOf=(text:string,w:number,equation=false)=>equation?st.size*4:pairHeight(text,w,st.size,st.font,st.bold||(!hasLanguageFonts(st)&&['Kokila','Mangal','Aptos'].includes(st.font)),st.lineHeight,languageGap,st);
 const pageDone=()=>{if(current.length)pages.push({title,items:current});current=[];height=0;};
 const add=(text:string,h:number)=>{height+=(current.length?gap:0)+h;current.push(text);};
 const joinParts=(parts:string[],bilingual:boolean)=>{if(!bilingual)return parts.join(' ').trim();const hi:string[]=[],en:string[]=[];for(const part of parts){const pair=pairedTheoryText(part);if(pair.secondary){hi.push(pair.primary);en.push(pair.secondary);}else (/[\u0900-\u097f]/.test(pair.primary)?hi:en).push(pair.primary);}return [hi.join(st.contentPlacement==='side-by-side'?'\n':' '),en.join(st.contentPlacement==='side-by-side'?'\n':' ')].filter(Boolean).join('\n');};
 for(const item of items){
  const equation=/^\$\$?.+\$\$?$/.test(item),list=st.bullets&&!equation&&!/^\d+[.)]\s/.test(item),w=g.w-(list?(st.contentPlacement==='side-by-side'&&pairedTheoryText(item).secondary?84:42):0);
  if(equation&&st.size*4>available)throw Error('An equation is too tall for the reserved teaching space.');
  let rest=item;
  while(rest){
   const room=available-height-(current.length?gap:0),h=heightOf(rest,w,equation),bilingual=!!pairedTheoryText(rest).secondary;
   if(h<=room+.01){add(rest,h);break;}
   const minimum=bilingual?lineHeight*2+languageGap:lineHeight*2;
   // Short points stay intact; long paragraphs use the space remaining on this page.
   if(current.length&&(equation||room<minimum||(h<=lineHeight*2+languageGap&&h<=available))){pageDone();continue;}
   let parts=splitTheoryPair(rest,w,room,st,languageGap),head=parts[0],tail=joinParts(parts.slice(1),bilingual);
   // Avoid a final one-word continuation when one more line can move with it.
   if(tail&&tail.split(/\s+/).length<=3&&room-lineHeight>=minimum){parts=splitTheoryPair(rest,w,room-lineHeight,st,languageGap);head=parts[0];tail=joinParts(parts.slice(1),bilingual);}
   if(!head||heightOf(head,w)>room+1)throw Error('Not enough teaching space at this font size. Reduce the reserved space.');
   add(head,heightOf(head,w));rest=tail;if(rest)pageDone();
  }
 }
 if(current.length||!pages.length)pages.push({title,items:current});
 return pages.map((page,i)=>({...s,id:i?s.id+'-theory-'+i:s.id,name:(page.title||'Theory notes')+(i?' · '+(i+1):''),text:page.items.join('\n\n'),theory:{title:page.title},edits:Object.fromEntries(Object.entries(s.edits).filter(([key])=>key==='heading')),continuation:undefined}));
}
/** Use the actual line layout, including picture cut-outs, when deciding slide breaks. */
function paginateFlowingTheory(p:Project,s:Slide):Slide[]{
 const title=s.edits['theory-title']??s.theory?.title??'',items=theoryContent(s),pages:Slide[]=[],pairedColumns=s.pairedColumns||[title,...items].some(text=>!!pairedTheoryText(text).secondary),pictures=imagesWithAnchors(p,s).map(image=>({...image,contentItem:image.contentAnchor?anchorItem(image.contentAnchor,items):image.contentItem??0})),placed=new Set<string>();let pending:string[]=[],indexes:number[]=[];
 const make=(values:string[],ids:number[],continuation=false):Slide=>arrangeImportedImages(p,{...s,pairedColumns,images:pictures.filter(image=>!placed.has(image.id)&&!continuation&&ids.includes(image.contentItem)),theory:{title},text:values.join('\n\n'),edits:Object.fromEntries(Object.entries(s.edits).filter(([key])=>key==='heading'))});
 const fits=(values:string[],ids:number[],continuation=false)=>!theoryLayout(p,make(values,ids,continuation)).warnings.length;
 const flush=()=>{if(pending.length){const page=make(pending,indexes);pages.push(page);page.images?.forEach(image=>placed.add(image.id));}pending=[];indexes=[];};
 if(!fits([],[]))throw Error('The heading needs more space. Reduce its size or shorten it.');
 for(const [index,item] of items.entries()){
  if(fits([...pending,item],[...indexes,index])){pending.push(item);indexes.push(index);continue;}
  // Keep a complete short paragraph/translation pair together when it fits on a fresh slide.
  if(pending.length&&fits([item],[index]))flush();
  const pair=pairedTheoryText(item),split=()=>pair.secondary?splitAlignedPair(pair.primary,pair.secondary,(hi,en,page)=>fits([...(page?[]:pending),[hi,en].filter(Boolean).join('\n')],[...(page?[]:indexes),index],page>0)).map(row=>[row.hi,row.en].filter(Boolean).join('\n')):splitFittingText(item,(text,page)=>fits([...(page?[]:pending),text],[...(page?[]:indexes),index],page>0));
  let parts:string[];try{parts=split();}catch(error){if(!pending.length)throw error;flush();parts=split();}
  parts.forEach((part,i)=>{pending.push(part);indexes.push(index);if(i<parts.length-1)flush();});
 }flush();if(!pages.length)pages.push(make([],[]));
 return pages.map((page,i)=>({...page,id:i?s.id+'-theory-'+i:s.id,name:(title||'Theory notes')+(i?' · '+(i+1):''),continuation:undefined}));
}

export function createTheorySlides(p:Project,mode:TheoryMode,seed?:Slide){return createTheoryFromBlocks(p,parseContent(p.source),mode,seed);}
export function createTheoryFromBlocks(p:Project,raw:SourceBlock[],mode:TheoryMode,seed?:Slide){
 const out:Slide[]=[];let skipped=0,pending:SourceBlock[]=[];
 const make=(extra:Partial<Slide>):Slide=>({...blankSlide(seed&&[2,3,4,5].includes(seed.templateIndex)?seed.templateIndex:p.theme.templateIndex),style:{...seed?.style,...p.sourceStyle,bullets:mode==='theory-bullets'},theme:seed?.theme?{...seed.theme}:undefined,timer:seed?.timer,reserve:seed?.reserve||'none',reserveWidth:seed?.reserveWidth??440,workSpace:seed?.workSpace??0,...extra});
 const flush=()=>{if(!pending.length)return;let text='';for(const [i,block] of pending.entries())text+=(i?(block.group===pending[i-1].group?'\n\n':'\n\n---\n\n'):'')+block.text;
  for(const section of theorySections(text,mode==='theory-bullets')){
   const s=make({layout:'theory',theory:{title:section.title},name:section.title||'Theory notes',text:section.items.join('\n\n'),sourceIds:pending.map(b=>b.id),blocks:[...pending]});out.push(...paginateTheory(p,s));
  }pending=[];
 };
 for(const block of raw){if(block.kind==='text'){pending.push(block);continue;}flush();if(block.kind==='question'){skipped++;continue;}out.push(...paginateSlide(p,make({layout:'table',blocks:[block],sourceIds:[block.id],name:'Theory table'})));}flush();
 if(!out.length)throw Error('No theory text found. Paste or upload notes, headings or paragraphs. Recognized MCQ blocks are excluded from theory-only mode.');
 return{slides:out,skipped};
}

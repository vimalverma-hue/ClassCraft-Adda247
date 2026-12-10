import {contentTextGroups,contentTextBox,isContentText} from './contentTextBox';
import {writeContentTextBodies} from './contentTextExport';
import {addQuestionIndents} from './questionIndentExport';
import {hasEmoji} from './emoji';
import {addEmojiText} from './emojiExport';
import {wrap} from './parser';
import {hasLanguageFonts} from './languageFonts';
import {imageView} from './slideImages';
import {keywordBackgrounds} from './keywordBackgrounds';
import {addTimerShapes,addTimerAnimations} from './timerExport';
﻿import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {rasterizeSlide} from './slideRaster';
import PptxGenJS from 'pptxgenjs';
import {jsPDF} from 'jspdf';
import {SlideCanvas} from './SlideCanvas';
import type {Element,Project,ResolvedSlide,TemplateSet} from './model';
import {resolveSlide} from './layout';
import {download} from './storage';
import {ensureProjectFonts} from './fonts';
import {answerOverlays,revealAnswer} from './answers';
import {addAnswerAnimations} from './animations';
import {nativeText} from './nativeText';
export type ExportOptions={format:'editable'|'visual'|'pdf';range:string;answers:boolean;notes:boolean;clickAnswers?:boolean;pdfHighlights?:boolean};
export function parseRange(range:string,count:number):number[]{if(!range.trim()||range.trim().toLowerCase()==='all')return Array.from({length:count},(_,i)=>i);const result:number[]=[];for(const part of range.split(',')){const m=/^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(part);if(!m)throw new Error('Use slide ranges such as 1-5, 7 or all.');const a=Number(m[1]),b=Number(m[2]||m[1]);if(a<1||b>count||a>b)throw new Error(`Slide range must be within 1-${count}.`);for(let i=a;i<=b;i++)if(!result.includes(i-1))result.push(i-1);}return result;}
export async function renderPNG(slide:ResolvedSlide):Promise<string>{await document.fonts.ready;const host=document.createElement('div');host.style.cssText='position:fixed;left:-20000px;top:0;width:1920px;height:1080px;pointer-events:none;';document.body.appendChild(host);const root=createRoot(host);try{flushSync(()=>root.render(<SlideCanvas slide={slide}/>));await document.fonts.ready;await Promise.all([...host.querySelectorAll('img')].map(async im=>{if(!im.complete)await im.decode();if(!im.naturalWidth)throw new Error('An image failed to load. Export stopped.');}));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return await rasterizeSlide(host.firstElementChild as HTMLElement);}finally{root.unmount();host.remove();}}
async function imageData(src:string){if(src.startsWith('data:image/'))return src;const r=await fetch(src);if(!r.ok)throw new Error('Template image failed to load: '+src);const b=await r.blob();return new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(b);});}
async function rasterElement(e:Element):Promise<string>{return renderPNG({id:e.id,name:e.id,notes:'',background:'transparent',warnings:[],elements:[e]});}
export async function exportDeck(p:Project,templates:TemplateSet,options:ExportOptions,onProgress:(s:string)=>void):Promise<Blob>{
 await ensureProjectFonts(p);const indexes=parseRange(options.range,p.slides.length);const chosen=indexes.filter(i=>options.answers||p.slides[i].layout!=='answer');if(!chosen.length)throw new Error('No slides match this export selection.');const resolved=chosen.map(i=>resolveSlide(p,p.slides[i],templates,i));if(resolved.some(s=>s.warnings.some(w=>/overflow|exceed|too tall|Missing/i.test(w))))throw new Error('Some slides overflow or have missing images. Use Reflow / split and resolve warnings before exporting.');
 const ppt=new PptxGenJS();ppt.defineLayout({name:'CLASS_16_9',width:13.333333,height:7.5});ppt.layout='CLASS_16_9';ppt.author='ClassCraft Adda247';ppt.subject='Teaching slides';ppt.title=p.name;
 const pdf=options.format==='pdf'?new jsPDF({orientation:'landscape',unit:'pt',format:[960,540],compress:true}):null;
 const indents=options.format==='editable'?resolved.flatMap((s,index)=>s.elements.filter(e=>!isContentText(e)&&e.questionInset&&!hasEmoji(e.text||'')).map(e=>({index,id:e.id,inset:e.questionInset!}))):[];
 const animated:{index:number;picture:boolean}[]=[],timers:{index:number;seconds:number}[]=[];
 for(let i=0;i<resolved.length;i++){const original=p.slides[chosen[i]];const s=options.format==='pdf'&&options.pdfHighlights?revealAnswer(original,resolved[i]):resolved[i];onProgress(`Rendering slide ${i+1} of ${resolved.length}`);const ps=options.format!=='pdf'?ppt.addSlide():null;if(ps)ps.background={color:s.background.replace('#','')};
  if(options.format==='pdf'||options.format==='visual'){const data=await renderPNG(options.format==='visual'?{...s,elements:s.elements.filter(e=>e.kind!=='timer')}:s);if(pdf){if(i)pdf.addPage([960,540],'landscape');pdf.addImage(data,'PNG',0,0,960,540,undefined,'FAST');}else ps!.addImage({data,x:0,y:0,w:13.333333,h:7.5});}
  else {const groups=contentTextGroups(s.elements),added=new Set<string>();for(const e of s.elements){const rect={x:e.x/144,y:e.y/144,w:e.w/144,h:e.h/144};if(e.kind==='text'){for(const [hi,box] of keywordBackgrounds(e,p.fonts?.kokilaBold).entries())ps!.addShape(ppt.ShapeType.rect,{x:box.x/144,y:box.y/144,w:box.w/144,h:box.h/144,line:{transparency:100},fill:{color:box.color.replace('#',''),transparency:Math.round((1-(e.opacity??1))*100)},objectName:'ClassSlide Keyword Highlight '+e.id+' '+hi});if(isContentText(e)){const group=groups.find(g=>g.parts.includes(e))!,content=contentTextBox(group.parts)!;if(!added.has(group.id)){ps!.addText(' ',{x:content.x/144,y:content.y/144,w:content.w/144,h:content.h/144,margin:0,objectName:'ClassSlide Content'+(group.id==='slide-content'?'':' '+group.id)});added.add(group.id);}if(hasEmoji(e.text||''))await addEmojiText(ps!,e,'ClassSlide Content Emoji '+e.id,true);}else if(hasEmoji(e.text||e.lines?.join('')||''))await addEmojiText(ps!,e,e.textBox?'ClassSlide Text Box '+e.textBox.id:'ClassSlide Text '+e.id);else ps!.addText(nativeText(e,true),{...rect,fontFace:e.font||p.style.font,fontSize:e.size||p.style.size,color:(e.color||'#171925').slice(1),bold:e.bold,align:e.justifiedLines?'left':e.align,margin:0,breakLine:false,paraSpaceAfter:0,lineSpacing:(e.size||p.style.size)*(e.lineHeight||1.35),wrap:false,valign:'top',objectName:e.textBox?'ClassSlide Text Box '+e.textBox.id:'ClassSlide Text '+e.id,transparency:Math.round((1-(e.opacity??1))*100)});}
   else if(e.kind==='rect')ps!.addShape(ppt.ShapeType.rect,{...rect,line:{transparency:100},fill:{color:(e.fill||'#ffffff').slice(1),transparency:Math.round((1-(e.opacity??1))*100)}});
   else if(e.kind==='image'){if(!e.src)throw new Error('Missing slide image.');const data=await imageData(e.src);if(e.imageSize){const view=imageView({x:e.x,y:e.y,w:e.w,h:e.h,fit:e.fit==='cover'?'cover':'contain',crop:e.imageCrop},...e.imageSize),w=view.w/144/view.crop.w,h=view.h/144/view.crop.h;ps!.addImage({data,x:view.x/144,y:view.y/144,w,h,sizing:{type:'crop',w:view.w/144,h:view.h/144,x:view.crop.x*w,y:view.crop.y*h},objectName:'ClassSlide Content Image'+(e.id==='content-image'?'':' '+e.id),transparency:Math.round((1-(e.opacity??1))*100)});}else if(e.objectPosition&&e.objectPosition!=='50% 50%'){ps!.addImage({data:await rasterElement(e),x:0,y:0,w:13.333333,h:7.5});}else{ps!.addImage({data,...rect,sizing:e.fit==='fill'?undefined:{type:e.fit==='cover'?'cover':'contain',w:rect.w,h:rect.h},transparency:Math.round((1-(e.opacity??1))*100)});}}
   else if(e.kind==='equation')ps!.addImage({data:await rasterElement(e),x:0,y:0,w:13.333333,h:7.5});
   else if(e.kind==='table'){
    const cols=Math.max(...e.rows!.map(r=>r.length)),size=e.size||26;
    const rows=e.rows!.map((r,ri)=>Array.from({length:cols},(_,ci)=>{
     const bold=!!e.bold||ri===0,text=r[ci]||'';
     const cell={...e,text,lines:e.cellLines?.[ri]?.[ci]||wrap(text,(e.columnWidths?.[ci]||e.w/cols)-32,size,e.font||p.style.font,bold,e),bold,highlight:undefined};
     return{text:hasEmoji(text)?'':nativeText(cell),options:{fill:{color:ri===0?(e.fill||'#e21b2e').slice(1):'FFFFFF',transparency:ri===0?0:100},color:ri===0?'ffffff':(e.color||'#171925').slice(1),bold}};
    }));
    const tableOptions={...rect,fontFace:e.font,fontSize:size,color:(e.color||'#171925').slice(1),border:{type:'solid' as const,pt:1,color:'a5a5a5'},margin:[7,8,7,8] as [number,number,number,number],colW:e.columnWidths?.map(w=>w/144)||Array(cols).fill(e.w/144/cols),rowH:e.rowHeights!.map(h=>h/144),lineSpacing:size*(e.lineHeight||1.35),paraSpaceAfter:0,valign:'top' as const,autoPage:false,verbose:false};
    ps!.addTable(rows,tableOptions);
    for(const [ri,row] of e.rows!.entries())for(const [ci,text] of row.entries()){if(hasEmoji(text))await addEmojiText(ps!,{...e,kind:'text',text,lines:e.cellLines?.[ri]?.[ci],x:e.x+(e.columnWidths||Array(cols).fill(e.w/cols)).slice(0,ci).reduce((a,b)=>a+b,0)+16,y:e.y+e.rowHeights!.slice(0,ri).reduce((a,b)=>a+b,0)+14,w:(e.columnWidths?.[ci]||e.w/cols)-32,h:e.rowHeights![ri]-28,bold:ri===0||!!e.bold,color:ri===0?'#ffffff':e.color,fill:undefined,highlight:undefined},'ClassSlide Table Cell '+ri+' '+ci);}
   }
  }
  }
  if(ps&&options.clickAnswers){const overlays=answerOverlays(original,s);for(const e of overlays){if(options.format==='visual'||hasEmoji(e.text||''))ps.addImage({data:await rasterElement(e),x:0,y:0,w:13.333333,h:7.5,objectName:'ClassSlide Answer Reveal'});else {if(e.answerBox)ps.addShape(ppt.ShapeType.roundRect,{x:e.answerBox.x/144,y:e.answerBox.y/144,w:e.answerBox.w/144,h:e.answerBox.h/144,rectRadius:12/144,line:{transparency:100},fill:{color:e.fill!.slice(1)},objectName:"ClassSlide Answer Background"});ps.addText(nativeText(e),{x:e.x/144,y:e.y/144,w:e.w/144,h:e.h/144,fontFace:e.font,fontSize:e.size,bold:e.bold,color:(e.color||'#12291c').slice(1),fill:e.answerBox?undefined:{color:e.fill!.slice(1)},shape:ppt.ShapeType.roundRect,rectRadius:12/144,line:{transparency:100},margin:e.padding?[e.padding[3]/2,e.padding[1]/2,e.padding[2]/2,e.padding[0]/2]:0,align:e.align,valign:'middle',wrap:false,lineSpacing:(e.size||24)*(e.lineHeight||1.35),paraSpaceAfter:0,objectName:'ClassSlide Answer Reveal'});}}if(overlays.length)animated.push({index:i,picture:options.format==='visual'||overlays.some(e=>hasEmoji(e.text||''))});}
  if(ps){const timer=s.elements.find(e=>e.kind==='timer')?.timer;if(timer){addTimerShapes(ppt,ps,timer);timers.push({index:i,seconds:timer.seconds});}}
  const emojiUsed=s.elements.some(e=>hasEmoji(e.text||'')||e.rows?.some(r=>r.some(hasEmoji)));if(ps&&((options.notes&&s.notes)||emojiUsed))ps.addNotes([(options.notes?s.notes:''),emojiUsed?'Emoji artwork: Twemoji contributors (CC BY 4.0). https://github.com/jdecked/twemoji — https://creativecommons.org/licenses/by/4.0/':''].filter(Boolean).join('\n'));if(pdf&&emojiUsed)pdf.setProperties({subject:'Emoji artwork: Twemoji contributors, CC BY 4.0. https://github.com/jdecked/twemoji'});
 }
 onProgress('Packaging download');if(pdf)return pdf.output('blob');if(options.format==='editable'||animated.length||timers.length||indents.length){let bytes=await ppt.write({outputType:'arraybuffer',compression:true}) as ArrayBuffer;if(options.format==='editable')bytes=await writeContentTextBodies(bytes,resolved);if(indents.length)bytes=await addQuestionIndents(bytes,indents);if(animated.length)bytes=await(await addAnswerAnimations(bytes,animated)).arrayBuffer();if(timers.length)return addTimerAnimations(bytes,timers);return new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});}return await ppt.write({outputType:'blob',compression:true}) as Blob;
}
export async function downloadDeck(p:Project,t:TemplateSet,o:ExportOptions,progress:(s:string)=>void){const blob=await exportDeck(p,t,o,progress);download(blob,`${p.name.replace(/[<>:"/\\|?*]/g,'-')}-${o.format}.${o.format==='pdf'?'pdf':'pptx'}`);}




import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {blankSlide,newProject,type Element,type TemplateSet} from '../src/model';
import {resolveSlide} from '../src/layout';
import {paginateTheory,theoryLayout} from '../src/theory';
import {createPassageGroup,autoFlowPassages} from '../src/passageFlow';
import {flowMCQContent} from '../src/mcqFlow';
import {answerOverlays} from '../src/answers';
import {exportDeck} from '../src/exporter';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const image={id:'image-test',assetId:'picture',wrapText:true,placement:{x:780,y:370,w:360,h:230,fit:'contain' as const}};
const asset={id:'picture',name:'Picture',width:1,height:1,data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgQIAKkZzlgAAAABJRU5ErkJggg=='};
const clean=(s:string)=>s.replace(/\s+/g,'');
const overlaps=(a:{x:number;y:number;w:number;h:number},b:{x:number;y:number;w:number;h:number})=>a.x<b.x+b.w-.1&&a.x+a.w>b.x+.1&&a.y<b.y+b.h-.1&&a.y+a.h>b.y+.1;
function setup(){const p=newProject();p.theme.mode='custom';p.style.size=20;p.style.lineHeight=1.35;p.assets.picture=asset;return p;}
it('uses full width above and below a central picture, and both free sides beside it',()=>{
 const p=setup(),text='This paragraph uses the available teaching space around the picture and stays completely editable. '.repeat(10),s={...blankSlide(),layout:'steps' as const,text,images:[image]},r=resolveSlide(p,s,templates,0),parts=r.elements.filter(e=>e.editId==='body');
 expect(r.warnings).toEqual([]);expect(clean(parts.map(e=>e.text).join(''))).toBe(clean(text));
 expect(parts.some(e=>e.y+e.h<=image.placement.y&&e.w===1760)).toBe(true);
 expect(parts.some(e=>e.y>=image.placement.y+image.placement.h&&e.w===1760)).toBe(true);
 expect(parts.some(e=>e.x+e.w<=image.placement.x&&e.y>=image.placement.y)).toBe(true);
 expect(parts.some(e=>e.x>=image.placement.x+image.placement.w&&e.y>=image.placement.y)).toBe(true);
 expect(parts.every(e=>!overlaps(e,image.placement))).toBe(true);
 expect(parts.every(e=>e.editText===text.trimEnd())).toBe(true);
});
it('keeps both language columns and matching paragraphs aligned around a picture on the divider',()=>{
 const p=setup();p.style.contentPlacement='side-by-side';
 const firstHi='यह अनुच्छेद चित्र के चारों ओर उपलब्ध जगह का उपयोग करता है और विद्यार्थियों को विषय समझने में सहायता करता है। '.repeat(3),firstEn='This paragraph uses the available area around the picture to explain the topic clearly to students. '.repeat(3);
 const s={...blankSlide(),layout:'theory' as const,theory:{title:''},text:firstHi+'\n'+firstEn+'\n\nअगला विषय यहाँ शुरू होता है।\nThe next topic starts here.',images:[{...image,placement:{...image.placement,y:300,h:180}}]};
 const pages=paginateTheory(p,s);expect(pages).toHaveLength(1);const r=resolveSlide(p,pages[0],templates,0),texts=r.elements.filter(e=>e.imageFlow&&e.kind==='text');
 expect(r.warnings).toEqual([]);expect(texts.every(e=>!overlaps(e,s.images[0].placement))).toBe(true);
 expect(texts.some(e=>e.x<900&&e.y>=500)).toBe(true);expect(texts.some(e=>e.x>900&&e.y>=500)).toBe(true);
 const next=texts.filter(e=>e.editId==='theory-item-1');expect(next).toHaveLength(2);expect(next[0].y).toBe(next[1].y);
});
it('continues an oversized unmatched translation pair instead of refusing side-by-side with an image',()=>{
 const p=setup();p.style.contentPlacement='side-by-side';const hi='विद्यार्थी चित्र के माध्यम से विषय की सभी विशेषताओं को समझ सकते हैं '.repeat(45)+'।',en='Students can understand all of the details by carefully observing the illustration '.repeat(55)+'.';
 const s={...blankSlide(),layout:'theory' as const,theory:{title:'विषय\nTopic'},text:hi+'\n'+en,images:[image]};
 const pages=paginateTheory(p,s);expect(pages.length).toBeGreaterThan(1);expect(pages.every(page=>!theoryLayout(p,page).warnings.length)).toBe(true);
 const combined=pages.map(s=>s.text).join(' ');expect(combined.match(/विद्यार्थी/g)).toHaveLength(45);expect(combined.match(/Students/g)).toHaveLength(55);expect(pages.every(s=>({...p.style,...s.style}).size===20)).toBe(true);
});
it('flows a translated passage around a moved image without the long-pair error or content loss',()=>{
 const p=setup();p.style.contentPlacement='side-by-side';p.languageMode='both';const hi='विद्यार्थी इस चित्र को ध्यान से देखें '.repeat(45)+'।',en='Students should look carefully at this picture '.repeat(60)+'.',text=hi+'\n\n'+en;
 p.slides=createPassageGroup(p,{...blankSlide(),layout:'mcq',text:'Q1. Which part?\nA. Root\nB. Stem'},{id:'passage',text,languages:{hi,en,renderedText:text}},'before',templates);
 p.slides[0].images=[image];const out=autoFlowPassages(p,templates);expect(out.slides.every((s,i)=>!resolveSlide(out,s,templates,i).warnings.length)).toBe(true);
 const combined=out.slides.map(s=>s.text).join(' ');expect(combined.match(/विद्यार्थी/g)).toHaveLength(45);expect(combined.match(/Students/g)).toHaveLength(60);
});
it('preserves the marked answer across wrapped option fragments and exports their preview coordinates',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{const p=setup(),s={...blankSlide(),layout:'mcq' as const,optionsMode:'vertical' as const,correctOption:0,answerReveal:true,text:'Q1. Which explanation is correct?\nA. '+('The root absorbs water and nutrients from the soil. ').repeat(5)+'\nB. Other answer',images:[{...image,placement:{x:900,y:250,w:450,h:160,fit:'contain' as const}}]};p.slides=[s];
 const next=flowMCQContent(p,templates),r=resolveSlide(next,next.slides[0],templates,0),answers=answerOverlays(next.slides[0],r);expect(answers.length).toBeGreaterThan(1);expect(new Set(answers.map(e=>e.id)).size).toBe(answers.length);
 const zip=await JSZip.loadAsync(await(await exportDeck(next,templates,{format:'editable',range:'all',answers:false,notes:false,clickAnswers:true},()=>{})).arrayBuffer()),xml=await zip.file('ppt/slides/slide1.xml')!.async('string'),doc=new JSDOM(xml,{contentType:'text/xml'}).window.document;
 for(const e of r.elements.filter(e=>e.imageFlow&&e.kind==='text')){const shape=[...doc.getElementsByTagNameNS('*','sp')].find(s=>s.getElementsByTagNameNS('*','cNvPr')[0]?.getAttribute('name')==='ClassSlide Text '+e.id)!;expect(shape).toBeTruthy();const offset=shape.getElementsByTagNameNS('*','off')[0];expect(Number(offset.getAttribute('x'))/6350).toBeCloseTo(e.x,1);expect(Number(offset.getAttribute('y'))/6350).toBeCloseTo(e.y,1);}
 }finally{vi.unstubAllGlobals();}
});

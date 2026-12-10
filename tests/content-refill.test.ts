import {expectContentElement} from './content-export-assertions';
import {it,expect,vi} from 'vitest';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {exportDeck} from '../src/exporter';
import fs from 'node:fs';
import {blankSlide,newProject,type Project,type TemplateSet} from '../src/model';
import {paginateTheory,theoryContent} from '../src/theory';
import {autoFlowTheory} from '../src/theoryFlow';
import {createAsIsSlides,autoFlowAsIs} from '../src/asIsContent';
import {styleWithPassageFlow,createPassageGroup,autoFlowPassages} from '../src/passageFlow';
import {addDocumentImages} from '../src/documentImageSlides';
import {resolveSlide} from '../src/layout';
import {asIsPair} from '../src/asIsLayout';
const t=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const items=Array.from({length:6},(_,i)=>`बिंदु ${i} में विद्यार्थी चित्र देखकर इस विषय को अच्छे से समझ सकते हैं।\nPoint ${i} helps the students understand this important topic by looking carefully at the illustration.`);
function setup(){const p=newProject();p.theme.mode='custom';p.style={...p.style,size:36,titleSize:28,lineHeight:1.25,contentPlacement:'side-by-side'};p.assets.pic={id:'pic',name:'Diagram',width:300,height:180,data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgQIAKkZzlgAAAABJRU5ErkJggg=='};p.documentImages=[1,3].map(n=>({id:'ref'+n,assetId:'pic',anchor:items[n].split('\n')[1],sourceName:'notes.docx'}));return p;}
function check(p:Project){for(const s of p.slides){const r=resolveSlide(p,s,t,0);expect(r.warnings).toEqual([]);for(const image of s.images||[])for(const e of r.elements.filter(e=>e.kind==='text'&&(e.imageFlow||e.id.startsWith('body')||e.id.startsWith('theory-')))){const b=image.placement;expect(e.x<b.x+b.w-.1&&e.x+e.w>b.x+.1&&e.y<b.y+b.h-.1&&e.y+e.h>b.y+.1).toBe(false);}}}
it('refills theory with matching pairs and moves both anchored images back with their text',()=>{
 let p=setup();p.slides=paginateTheory(p,{...blankSlide(),layout:'theory',theory:{title:'चित्र\nIllustrations'},text:items.join('\n\n')});p=autoFlowTheory(addDocumentImages(p,t));const large=p.slides.length;expect(large).toBeGreaterThan(1);check(p);
 p=autoFlowTheory(styleWithPassageFlow(p,p.slides.at(-1)!.id,false,{size:15}));expect(p.slides.length).toBeLessThan(large);expect(p.slides[0].images).toHaveLength(2);expect(p.slides.flatMap(s=>s.images||[])).toHaveLength(2);check(p);
 expect(p.slides[0].theoryFlow!.items).toEqual(items);expect(autoFlowTheory(p)).toBe(p);
 const bigger=autoFlowTheory(styleWithPassageFlow(p,p.slides[0].id,true,{size:36}));expect(bigger.slides.length).toBeGreaterThan(p.slides.length);expect(bigger.slides.flatMap(s=>s.images||[])).toHaveLength(2);check(bigger);
});
it('retains an edit on a continuation when it flows back into the earlier page',()=>{
 let p=setup();p.slides=paginateTheory(p,{...blankSlide(),layout:'theory',theory:{title:''},text:items.join('\n\n')});const last=p.slides.at(-1)!;last.edits['theory-item-0']=theoryContent(last)[0].replace('Point','Edited point');p=autoFlowTheory(styleWithPassageFlow(p,last.id,false,{size:15}));expect(p.slides.flatMap(theoryContent).join(' ')).toContain('Edited point');expect(p.slides.flatMap(theoryContent).join(' ').match(/Edited point/g)).toHaveLength(1);
});
it('keeps an additional paragraph typed into a continued page',()=>{
 let p=setup();p.slides=paginateTheory(p,{...blankSlide(),layout:'theory',theory:{title:''},text:items.join('\n\n')});const last=p.slides.at(-1)!;last.edits.body=last.text+'\n\nनया बिंदु सुरक्षित है।\nThe newly added point stays safe.';
 p=autoFlowTheory(styleWithPassageFlow(p,last.id,false,{size:15}));const text=p.slides.flatMap(theoryContent).join(' ');expect(text.match(/newly added point/g)).toHaveLength(1);expect(text).toContain('नया बिंदु सुरक्षित है।');
});
it('formats As is headings/bullets and repacks bilingual content with both imported pictures',()=>{
 let p=setup();p.source='**चित्र**\n**Illustrations**\n\n'+items.join('\n\n');p=createAsIsSlides(p);p=autoFlowAsIs(addDocumentImages(p,t));const large=p.slides.length;expect(large).toBeGreaterThan(1);check(p);
 p=autoFlowAsIs(styleWithPassageFlow(p,p.slides.at(-1)!.id,false,{size:15}));expect(p.slides.length).toBeLessThan(large);expect(p.slides[0].images).toHaveLength(2);check(p);expect(autoFlowAsIs(p)).toBe(p);
 const r=resolveSlide(p,p.slides[0],t,0);expect(r.elements.some(e=>e.text==='Illustrations'&&e.bold&&e.size===28)).toBe(true);expect(r.elements.some(e=>e.text?.startsWith('• '))).toBe(true);
 const combined=p.slides.map(s=>s.text).join(' ');for(let i=0;i<6;i++){expect(combined.match(new RegExp('Point '+i+' helps','g'))).toHaveLength(1);expect(combined).toContain('बिंदु '+i);}
 for(const image of p.slides[0].images!)expect(image.placement.x+image.placement.w/2).toBeCloseTo(960);
 expect(asIsPair(p.source)?.hi).toContain('बिंदु 5');
});
it('moves passage images with their matching text when a continued MCQ passage shrinks',()=>{
 let p=setup();p.languageMode='both';const hi=items.map(v=>v.split('\n')[0]).join('\n\n'),en=items.map(v=>v.split('\n')[1]).join('\n\n'),text=hi+'\n\n'+en;
 p.slides=createPassageGroup(p,{...blankSlide(),layout:'mcq',text:'Q1. Choose?\nA. First\nB. Second'},{id:'context',text,languages:{hi,en,renderedText:text}},'before',t);p=autoFlowPassages(addDocumentImages(p,t),t);const large=p.slides.length;
 p=autoFlowPassages(styleWithPassageFlow(p,p.slides[0].id,false,{size:15}),t);expect(p.slides.length).toBeLessThan(large);expect(p.slides[0].images).toHaveLength(2);expect(p.slides.flatMap(s=>s.images||[])).toHaveLength(2);check(p);
});
it('exports refilled headings, bullets, text and both pictures at the preview coordinates',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{let p=setup();p.source='**चित्र**\n**Illustrations**\n\n'+items.join('\n\n');p=autoFlowAsIs(addDocumentImages(createAsIsSlides(p),t));p=autoFlowAsIs(styleWithPassageFlow(p,p.slides[0].id,true,{size:15}));
 const r=resolveSlide(p,p.slides[0],t,0),zip=await JSZip.loadAsync(await(await exportDeck(p,t,{format:'editable',range:'all',answers:false,notes:false,clickAnswers:true},()=>{})).arrayBuffer()),xml=await zip.file('ppt/slides/slide1.xml')!.async('string'),doc=new JSDOM(xml,{contentType:'text/xml'}).window.document;
 expect(xml).toContain('Illustrations');expect(xml).toContain('•');
 for(const e of r.elements.filter(e=>e.editId==='body'||e.id.startsWith('image-import-'))){if(e.kind==='text'){expectContentElement(doc,e);continue;}const name=e.kind==='image'?'ClassSlide Content Image '+e.id:'ClassSlide Text '+e.id,node=[...doc.getElementsByTagNameNS('*','cNvPr')].find(n=>n.getAttribute('name')===name)!;expect(node).toBeTruthy();const shape=node.parentElement!.parentElement!,off=shape.getElementsByTagNameNS('*','off')[0];expect(Number(off.getAttribute('x'))/6350).toBeCloseTo(e.x,1);expect(Number(off.getAttribute('y'))/6350).toBeCloseTo(e.y,1);}
 }finally{vi.unstubAllGlobals();}
});

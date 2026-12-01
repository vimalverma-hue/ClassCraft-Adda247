import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {newProject,blankSlide,defaultContentTypography,type TemplateSet} from '../src/model';
import {importDocumentContent} from '../src/documentImageSlides';
import {createMCQDeck} from '../src/mcqSlides';
import {createTheorySlides} from '../src/theory';
import {createAsIsSlides} from '../src/asIsContent';
import {resolveSlide} from '../src/layout';
import {exportDeck} from '../src/exporter';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const mcq='Q1. राजधानी क्या है? / What is the capital?\nA. दिल्ली / Delhi\nB. मुंबई / Mumbai';
it('starts with Kokila Bold, 20 pt body/options and 1.2 line spacing',()=>{
 expect(newProject().style).toMatchObject({font:'Kokila',bold:true,size:20,optionSize:20,lineHeight:1.2});
});
it.each(['mcq','theory','as-is'])('uses new-content defaults for %s even after an earlier slide used custom language fonts',mode=>{
 const old=newProject();old.style={...old.style,font:'Mangal',size:40,optionSize:32,lineHeight:1.8,hindiFont:'Mangal',englishFont:'Aptos'};
 const seed={...blankSlide(),style:{font:'Aptos',size:35,optionSize:30,lineHeight:1.6,hindiFont:'Mangal',englishFont:'Aptos'}};
 old.slides=[seed];const before=structuredClone(old);
 const p=importDocumentContent(old,mode==='mcq'?mcq:'# शीर्षक / Heading\n\nयह पहला अनुच्छेद है। / This is the first paragraph.',false);
 expect(p.sourceStyle).toEqual(defaultContentTypography);expect(old).toEqual(before);expect(p.slides).toBe(old.slides);
 const slides=mode==='mcq'?createMCQDeck(p,templates,seed).project.slides:mode==='theory'?createTheorySlides(p,'theory-paragraphs',seed).slides:createAsIsSlides(p,seed).slides;
 for(const slide of slides){expect({...p.style,...slide.style}).toMatchObject(defaultContentTypography);expect(resolveSlide(p,slide,templates,0).warnings).toEqual([]);}
});
it('consumes pending source typography so later manual styling survives re-creation',()=>{
 const p=importDocumentContent(newProject(),mcq,false),built=createMCQDeck(p,templates).project;
 expect(built.sourceStyle).toBeUndefined();built.slides[0].style.size=27;
 expect(createMCQDeck(built,templates,built.slides[0]).project.slides[0].style.size).toBe(27);
 const asIs=createAsIsSlides(importDocumentContent(newProject(),'A paragraph.',false));expect(asIs.sourceStyle).toBeUndefined();
});
it('exports new bilingual MCQs as editable Kokila Bold at 20 pt with matching preview line spacing',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{
 const p=createMCQDeck(importDocumentContent(newProject(),mcq,false),templates).project;p.theme.mode='custom';
 const r=resolveSlide(p,p.slides[0],templates,0),elements=r.elements.filter(e=>e.id==='question'||e.id.startsWith('option-'));
 for(const e of elements)expect(e).toMatchObject({font:'Kokila',bold:true,size:20,lineHeight:1.2});
 const blob=await exportDeck(p,templates,{format:'editable',range:'all',answers:false,notes:false,clickAnswers:false},()=>{}),zip=await JSZip.loadAsync(await blob.arrayBuffer());
 const doc=new JSDOM(await zip.file('ppt/slides/slide1.xml')!.async('string'),{contentType:'text/xml'}).window.document;
 for(const e of elements){const shape=[...doc.getElementsByTagNameNS('*','sp')].find(n=>n.getElementsByTagNameNS('*','cNvPr')[0]?.getAttribute('name')==='ClassSlide Text '+e.id)!;expect(shape).toBeTruthy();expect([...shape.getElementsByTagNameNS('*','latin')].every(n=>n.getAttribute('typeface')==='Kokila')).toBe(true);expect([...shape.getElementsByTagNameNS('*','rPr')].every(n=>n.getAttribute('sz')==='2000'&&n.getAttribute('b')==='1')).toBe(true);expect(shape.getElementsByTagNameNS('*','spcPts')[0].getAttribute('val')).toBe('2400');}
 }finally{vi.unstubAllGlobals();}
});

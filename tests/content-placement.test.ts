import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {blankSlide,newProject,type TemplateSet} from '../src/model';
import {resolveSlide} from '../src/layout';
import {answerOverlays} from '../src/answers';
import {exportDeck} from '../src/exporter';
import {theoryLayout,paginateTheory} from '../src/theory';
import {createPassageGroup,autoFlowPassages,styleWithPassageFlow} from '../src/passageFlow';
import {translationRows} from '../src/translationRows';
import {contentGeometry} from '../src/parser';
import {flowMCQContent} from '../src/mcqFlow';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const floorQuestion='Q1. E lives and cooks on the floor.\nE मंजिल पर रहता है और पकाता है।\nA. second; hen / दूसरी; मुर्गी\nB. fourth; Crab / चौथी; केकड़ा\nC. third; pork / तीसरी; सूअर का मांस\nD. fifth; Crab / पाँचवीं; केकड़ा\nE. first; pork / पहली; सूअर का मांस';
function sample(){const p=newProject();p.theme.mode='custom';p.style.contentPlacement='side-by-side';p.slides=[{...blankSlide(),layout:'mcq',mcqOnly:true,text:'Q1. भारत की राजधानी क्या है?\nWhat is the capital of India?\nA. दिल्ली / Delhi\nB. मुंबई / Mumbai\nC. चेन्नई / Chennai\nD. जयपुर / Jaipur',correctOption:0,answerReveal:true}];return p;}
it('keeps bilingual MCQs stacked with combined options when paragraph placement is side by side',()=>{
 const p=sample(),s=p.slides[0],r=resolveSlide(p,s,templates,0),q=r.elements.find(e=>e.id==='question')!;
 expect(q.text).toBe('Q1. भारत की राजधानी क्या है?\nWhat is the capital of India?');expect(r.elements.some(e=>e.id==='question-translation'||e.id==='language-divider')).toBe(false);expect(r.warnings).toEqual([]);
 const overlays=answerOverlays(s,r);expect(overlays).toHaveLength(1);expect(overlays[0].text).toBe('A. दिल्ली / Delhi');
 p.style.questionLanguageOrder='en-first';const english=resolveSlide(p,s,templates,0);expect(english.elements.find(e=>e.id==='question')!.text).toBe('Q1. What is the capital of India?\nभारत की राजधानी क्या है?');expect(english.elements.find(e=>e.id==='option-0')!.text).toBe('A. Delhi / दिल्ली');expect(s.text).toContain('मुंबई / Mumbai');
 p.style.contentPlacement='stacked';expect(resolveSlide(p,s,templates,0).elements).toEqual(english.elements);
});
it('keeps a single-language slide unchanged and applies selected/all-slide scope',()=>{
 const p=sample();p.slides.push({...blankSlide(),layout:'mcq',text:'Q2. English question?\nA. One\nB. Two'});expect(resolveSlide(p,p.slides[1],templates,1).elements.some(e=>e.id==='language-divider')).toBe(false);
 const selected=styleWithPassageFlow(p,p.slides[0].id,false,{contentPlacement:'stacked'});expect(selected.slides[1].style.contentPlacement).toBeUndefined();
 const all=styleWithPassageFlow(selected,p.slides[0].id,true,{contentPlacement:'side-by-side'});expect(all.slides.every(s=>s.style.contentPlacement==='side-by-side')).toBe(true);
});
it.each(['en-first','hi-first'] as const)('uses normal adaptive options in the supplied five-option MCQ with %s',order=>{
 const p=sample();p.style={...p.style,size:24,optionSize:18,questionLanguageOrder:order};
 const s={...p.slides[0],text:floorQuestion,optionsMode:'adaptive' as const,correctOption:4},before=JSON.stringify(s),r=resolveSlide(p,s,templates,0),g=contentGeometry(p,s);
 const q=r.elements.find(e=>e.id==='question')!,options=r.elements.filter(e=>e.id.startsWith('option-'));
 expect(q.x).toBe(g.x);expect(q.w).toBe(g.w);expect(q.text!.match(/Q1\./g)).toHaveLength(1);expect(q.text!.split('\n')[0]).toContain(order==='en-first'?'lives':'मंजिल');
 expect(options).toHaveLength(5);expect(options.every(e=>e.text!.includes(' / '))).toBe(true);
 expect(options[0].y).toBe(options[1].y);expect(options[1].x).toBeGreaterThan(options[0].x);expect(options[2].x).toBe(options[0].x);expect(options[4].x).toBe(options[0].x);expect(options[2].y).toBe(options[3].y);
 expect(r.warnings).toEqual([]);expect(answerOverlays(s,r)[0].text).toContain('E.');expect(JSON.stringify(s)).toBe(before);
 const vertical=resolveSlide(p,{...s,optionsMode:'vertical'},templates,0).elements.filter(e=>e.id.startsWith('option-'));expect(vertical.every(e=>e.x===g.x)).toBe(true);
});
it('keeps passage columns above a repeated MCQ and stops the divider before the question',()=>{
 const p=sample();p.style={...p.style,size:22,optionSize:22};
 const s={...p.slides[0],mcqContext:{id:'context',text:'छह लोग एक इमारत में रहते हैं।\nSix people live in a building.'}},r=resolveSlide(p,s,templates,0);
 const passages=r.elements.filter(e=>e.editId==='passage'),q=r.elements.find(e=>e.id==='question')!,divider=r.elements.find(e=>e.id==='language-divider')!;
 expect(passages).toHaveLength(2);expect(passages[0].y).toBe(passages[1].y);expect(q.y).toBeGreaterThan(Math.max(...passages.map(e=>e.y+e.h)));expect(divider.y+divider.h).toBeLessThan(q.y);expect(q.w).toBe(contentGeometry(p,s).w);expect(r.warnings).toEqual([]);
});
it('measures long MCQ continuations using the same stacked layout that is displayed',()=>{
 const p=sample();p.style.size=28;p.style.optionSize=22;p.slides[0].text='Q1. '+('Read this sentence carefully before choosing the correct option. '.repeat(50))+'\n'+('सही विकल्प चुनने से पहले इस वाक्य को ध्यान से पढ़ें। '.repeat(50))+'\nA. दिल्ली / Delhi\nB. मुंबई / Mumbai';
 const next=flowMCQContent(p,templates);expect(next.slides.length).toBeGreaterThan(1);
 for(const [i,s] of next.slides.entries()){const r=resolveSlide(next,s,templates,i);expect(r.elements.some(e=>e.id==='language-divider')).toBe(false);expect(r.warnings).toEqual([]);}
 expect(next.slides.map(s=>s.text).join(' ')).toContain('Delhi');
});
it('lays out theory headings and bullets in two aligned language columns, splitting long content without loss',()=>{
 const p=sample(),s={...blankSlide(),layout:'theory' as const,theory:{title:'संविधान\nConstitution'},text:'भारत एक गणराज्य है।\nIndia is a republic.\n\nसंविधान सर्वोच्च कानून है।\nThe constitution is the supreme law.',style:{bullets:true}};
 const r=theoryLayout(p,s);expect(r.warnings).toEqual([]);expect(r.elements.find(e=>e.id==='theory-title')!.y).toBe(r.elements.find(e=>e.id==='theory-title-en')!.y);expect(r.elements.filter(e=>e.id.startsWith('theory-bullet-'))).toHaveLength(4);
 const hi='भारत एक लोकतांत्रिक गणराज्य है। '.repeat(35),en='India is a democratic republic. '.repeat(35),pages=paginateTheory(p,{...s,text:hi.trim()+'\n'+en.trim()});
 expect(pages.length).toBeGreaterThan(1);expect(pages.every(page=>!theoryLayout(p,page).warnings.length)).toBe(true);
 const text=pages.map(page=>page.text).join(' ');expect((text.match(/लोकतांत्रिक/g)||[]).length).toBe(35);expect((text.match(/democratic/g)||[]).length).toBe(35);
});
it('exports a stacked editable MCQ and reveals its combined bilingual answer on one click',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{const p=sample(),zip=await JSZip.loadAsync(await(await exportDeck(p,templates,{format:'editable',range:'all',answers:false,notes:false,clickAnswers:true},()=>{})).arrayBuffer()),xml=await zip.file('ppt/slides/slide1.xml')!.async('string');
 const d=new JSDOM(xml,{contentType:'text/xml'}).window.document,shapes=[...d.getElementsByTagNameNS('*','cNvPr')],answers=shapes.filter(e=>e.getAttribute('name')==='ClassSlide Answer Reveal');
 expect(shapes.some(e=>e.getAttribute('name')==='ClassSlide Text question-translation')).toBe(false);expect(shapes.some(e=>e.getAttribute('name')==='ClassSlide Text question')).toBe(true);expect(answers).toHaveLength(1);expect(xml).toContain('भारत');expect(xml).toContain('capital');expect(xml).toContain('Delhi');
 for(const e of answers)expect(xml).toContain('spid="'+e.getAttribute('id')+'"');
 expect([...d.getElementsByTagNameNS('*','cTn')].filter(e=>e.getAttribute('nodeType')==='clickEffect')).toHaveLength(1);
 }finally{vi.unstubAllGlobals();}
});

it('paginates a long translated passage into paired columns and switches back without dropping either language',()=>{
 const p=sample();p.languageMode='both';const hi='भारत में विद्यार्थी जानकारी पढ़ते हैं। '.repeat(40).trim(),en='Students read the information in India. '.repeat(40).trim(),text=hi+'\n\n'+en;
 p.slides=createPassageGroup(p,p.slides[0],{id:'passage',text,languages:{hi,en,renderedText:text}},'before',templates);
 const pages=p.slides.filter(s=>s.passageFlow?.role==='passage');expect(pages.length).toBeGreaterThan(1);
 for(const s of pages){const r=resolveSlide(p,s,templates,0);expect(r.warnings).toEqual([]);expect(r.elements.some(e=>e.id==='language-divider')).toBe(true);}
 const output=pages.map(s=>s.text).join(' ');expect((output.match(/विद्यार्थी/g)||[]).length).toBe(40);expect((output.match(/Students/g)||[]).length).toBe(40);
 const restored=autoFlowPassages(styleWithPassageFlow(p,p.slides[0].id,true,{contentPlacement:'stacked'}),templates),again=restored.slides.filter(s=>s.passageFlow?.role==='passage').map(s=>s.text).join(' ');
 expect((again.match(/विद्यार्थी/g)||[]).length).toBe(40);expect((again.match(/Students/g)||[]).length).toBe(40);
});

it('starts each translation opposite its own paragraph even when the preceding English paragraph wraps much longer',()=>{
 const p=sample(),hi='यह पहला अनुच्छेद है।\nयह दूसरा अनुच्छेद है।',en='This first paragraph describes the entire topic in considerable detail so it needs several lines in the English column while its Hindi translation remains much shorter.\nThis is the second paragraph.';
 const s={...blankSlide(),layout:'steps' as const,text:hi+'\n\n'+en};
 for(const order of ['hi-first','en-first'] as const){p.style.questionLanguageOrder=order;const r=resolveSlide(p,s,templates,0),first=r.elements.filter(e=>e.editId==='body'&&!e.id.includes('-row-')),second=r.elements.filter(e=>e.id.includes('body-row-1'));
  expect(first).toHaveLength(2);expect(second).toHaveLength(2);expect(second[0].y).toBe(second[1].y);expect(second[0].y).toBeGreaterThanOrEqual(Math.max(...first.map(e=>e.y+e.h)));expect(second[0].text).toContain(order==='hi-first'?'दूसरा':'second');
 }
 // Different sentence counts cannot be treated as a reliable one-to-one pairing.
 expect(translationRows('हिंदी वाक्य। दूसरा वाक्य।','One translated paragraph covering both sentences.')).toHaveLength(1);
});

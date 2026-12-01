import {it,expect} from 'vitest';
import fs from 'node:fs';
import {extractMCQs} from '../src/mcq';
import {createMCQDeck} from '../src/mcqSlides';
import {newProject,type TemplateSet} from '../src/model';
import {resolveSlide} from '../src/layout';
import {ensureClassSlides} from '../src/classSlides';
import {autoFlowTheory} from '../src/theoryFlow';
import {exportDeck} from '../src/exporter';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
const source=fs.readFileSync('tests/fixtures/machine-passage.txt','utf8');
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
it('keeps the user’s exact pasted machine passage and all inline C/D options',()=>{
 const {questions}=extractMCQs(source);expect(questions.map(q=>q.number)).toEqual(['42','43','44','45']);
 for(const q of questions){expect(q.context?.text).toContain('एक संख्या व्यवस्था मशीन');expect(q.context?.text).toContain('Step V: 7 16 16 23 27 28 41 66');expect(q.context?.text).toContain('775 331 215 891 672 884 118 201');expect(q.context?.text).toContain('दिशा-निर्देश');}
 expect(questions.map(q=>q.options.length)).toEqual([5,5,5,4]);expect(questions[1].options.map(o=>o.text)).toEqual(['672','214','118','331','None of the above']);
});
it('retains the pasted passage after the app commit pipeline, in both placement modes',()=>{
 for(const mcqPassageMode of ['before','repeat'] as const){
  const p={...newProject(),source,mcqPassageMode};const result=createMCQDeck(p,templates),project=ensureClassSlides(autoFlowTheory(result.project),p);
  const resolved=project.slides.map((s,i)=>resolveSlide(project,s,templates,i));
  const all=resolved.flatMap(r=>r.elements.map(e=>e.text||'')).join('\n');
  expect(all).toContain('एक संख्या व्यवस्था मशीन');expect(all).toContain('Step V:');expect(all).toContain('775 331 215 891 672 884 118 201');expect(all).toContain('ध्यानपूर्वक');expect(resolved.flatMap(r=>r.warnings)).toEqual([]);
 }
});
it('does not require a long passage or a special passage heading',()=>{
 const q=extractMCQs('Input: 8 2 6 4\n1. Which is first?\nA) 8\nB) 4').questions[0];expect(q.context?.text).toBe('Input: 8 2 6 4');
});
it('keeps a new unlabelled passage between two question groups after an answer and solution',()=>{
 const text='1. What is 2+2?\nA) 4\nB) 6\nAnswer: A\nExplanation: Addition gives four.\n\nएक मशीन संख्याओं को घटते क्रम में रखती है।\nInput: 7 2 9 4\nStep I: 9 7 4 2\n2. पहला अंक कौन सा है?\nA) 9\nB) 7';
 const q=extractMCQs(text).questions;expect(q[0].context).toBeUndefined();expect(q[1].context?.text).toBe('एक मशीन संख्याओं को घटते क्रम में रखती है।\nInput: 7 2 9 4\nStep I: 9 7 4 2');
});
it('preserves Description and Note when they are part of the question before options',()=>{
 for(const prefix of ['Q1.','1.']){const q=extractMCQs(prefix+' Study the machine.\nDescription: It sorts numbers in descending order.\nNote: Repeated numbers remain unchanged.\nInput: 4 8 4\nWhich number comes first?\nA) 4\nB) 8').questions[0];expect(q.question).toContain(prefix+' Study the machine.');expect(q.question).toContain('Description: It sorts numbers');expect(q.question).toContain('Note: Repeated numbers');}
});
it('includes context with MCQs by default, and retains the fifth option visible in the supplied image',()=>{
 const p={...newProject(),source:source+'\n\n(e) None of the above'};
 const {project,analysis}=createMCQDeck(p,templates);expect(analysis.questions.map(q=>q.options.length)).toEqual([5,5,5,5]);
 const mcqs=project.slides.filter(s=>s.layout==='mcq');expect(mcqs).toHaveLength(4);
 expect(mcqs.every(s=>s.passageFlow?.context.text.includes('775 331 215 891 672 884 118 201'))).toBe(true);
});
it('exports the supplied passage, every Input/Step and all options in both modes without adding answers',async()=>{
 const prior=(globalThis as any).document;(globalThis as any).document={fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})};
 try{
  const t=structuredClone(templates);for(const variant of ['dark','light'] as const)for(const slide of t[variant].slides)for(const item of slide.items)if(item.src)item.src='data:image/jpeg;base64,'+fs.readFileSync('public'+item.src).toString('base64');
  for(const mcqPassageMode of ['before','repeat'] as const){
   const p={...newProject(),source:source+'\n\n(e) None of the above',mcqPassageMode}, {project}=createMCQDeck(p,t);
   const blob=await exportDeck(project,t,{format:'editable',range:'all',answers:false,notes:false,clickAnswers:true},()=>{}),bytes=await blob.arrayBuffer(),zip=await JSZip.loadAsync(bytes),dom=new JSDOM().window;let passageText='';
   for(const [index,s] of project.slides.entries()){
    const xml=await zip.file(`ppt/slides/slide${index+1}.xml`)!.async('string'),doc=new dom.DOMParser().parseFromString(xml,'application/xml');expect(doc.querySelector('parsererror')).toBeNull();
    const text=[...doc.getElementsByTagNameNS('*','t')].map(n=>n.textContent).join(' ').replace(/\s+/g,' ');expect(xml).not.toContain('ClassSlide Answer Reveal');passageText+=' '+text;
    if(s.layout==='mcq'){
     expect(text).toContain('(d)');expect(text).toContain('(e)');
     if(mcqPassageMode==='repeat'||project.slides.filter(v=>v.layout==='mcq')[0]===s){
      expect(passageText).toContain('एक संख्या व्यवस्था मशीन');for(const step of ['I','II','III','IV','V'])expect(passageText).toContain('Step '+step+':');expect(passageText).toContain('775 331 215 891 672 884 118 201');
     }
     passageText='';
    }
   }
   fs.mkdirSync('test-output',{recursive:true});fs.writeFileSync('test-output/machine-passage-'+mcqPassageMode+'.pptx',Buffer.from(bytes));
  }
 }finally{(globalThis as any).document=prior;}
});

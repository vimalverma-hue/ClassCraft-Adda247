import {it,expect} from 'vitest';
import fs from 'node:fs';
import {extractMCQs} from '../src/mcq';
import {createMCQDeck} from '../src/mcqSlides';
import {newProject,type TemplateSet} from '../src/model';
import {resolveSlide} from '../src/layout';
import {exportProject,importProject} from '../src/storage';

const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const passage=`एक संख्या व्यवस्था मशीन को जब शब्दों और संख्याओं की एक इनपुट लाइन दी जाती है तब वह प्रत्येक चरण में एक विशेष नियम का पालन कर उन्हें पुनर्व्यवस्थित करती है।
निम्नलिखित इनपुट पुनर्व्यवस्था का एक चित्रण है।
Input: 567 188 348 227 611 992 723 937
Step I: 992 567 188 348 227 611 723 937
Step II: 992 937 567 188 348 227 611 723
Step III: 992 937 567 188 348 723 227 611
Step IV: 27 66 41 16 28 23 16 7
Step V: 7 16 16 23 27 28 41 66
चरण V उपरोक्त इनपुट का आउटपुट है।
सवाल के लिए इनपुट:
775 331 215 891 672 884 118 201`;
const questions=`42. निम्नलिखित में से कौन सा इनपुट का अंतिम चरण है?
(a) 2 6 10 17 25 48 49 11
(b) 2 6 9 11 17 19 40 42
(c) 2 10 11 25 48 49 6 17
(d) 17 2 10 11 25 48 6 49
(e) None of the above
43. चरण IV में दाएँ छोर से छठी संख्या के दाएँ से तीसरी संख्या कौन सी है?
(a) 672
(b) 214
(c) 118
(d) 331
(e) None of the above
44. दिए गए इनपुट को पूरा करने के लिए कितने चरणों की आवश्यकता होगी?
(a) सात
(b) छह
(c) आठ
(d) चार
(e) इनमें से कोई नहीं
45. चरण VI में दाएँ छोर से सातवीं संख्या के बाएँ से छठा तत्व कौन सा है?
(a) 9
(b) 2
(c) 17
(d) 6
(e) None of the above`;
const source=`दिशा-निर्देश (42-45): निम्नलिखित जानकारी को
ध्यानपूर्वक पढ़ें और नीचे दिए गए प्रश्नों के उत्तर दें:
${passage}
${questions}
Answer key
42-B, 43-C, 44-D, 45-A`;
const compact=(s:string)=>s.replace(/\s+/g,' ').trim();
it('keeps the entire number-machine passage and five options, including the direction heading',()=>{
 const {questions:result}=extractMCQs(source);
 expect(result).toHaveLength(4);expect(new Set(result.map(q=>q.context?.id)).size).toBe(1);
 expect(result.map(q=>q.correctOption)).toEqual([1,2,3,0]);
 for(const q of result){expect(compact(q.context?.text||'')).toBe(compact(source.slice(0,source.indexOf(questions))));expect(q.options).toHaveLength(5);expect(q.question).not.toMatch(/दिशा|Step/);}
});
it('honours passage ranges and new direction boundaries without swallowing a passage into an option',()=>{
 const input=`Directions (1-2): Read the following information and answer the following questions:
Six people sit in a row. Alice is immediately left of Bob. Carol sits at the right end.
1. Who is left of Bob?
A) Alice
B) Carol
2. Who sits at the end?
A) Bob
B) Carol
Directions (3-3): Read the following information and answer the following questions:
Input: red blue green
Step I: blue green red
3. What is first?
A) blue
B) red
4. Independent question?
A) Yes
B) No`;
 const q=extractMCQs(input).questions;expect(q).toHaveLength(4);expect(q[0].context?.id).toBe(q[1].context?.id);expect(q[2].context?.text).toContain('Input: red blue green\nStep I: blue green red');expect(q[1].options[1].text).toBe('Carol');expect(q[3].context).toBeUndefined();
});
it('retains unlabelled introductory prose, but not an isolated chapter heading or an explanation',()=>{
 const prose='A farmer has three fields. The first is twice the size of the second. The third measures 120 square metres.';
 const q=extractMCQs(prose+'\n\n1. What is the size?\nA) 20\nB) 40\nAnswer: B\nExplanation: This is an unrelated solution.\n2. What is next?\nA) 10\nB) 20').questions;
 expect(q[0].context?.text).toBe(prose);expect(q[1].context?.text).toBe(prose);
 expect(extractMCQs('Mathematics\n1. What is 2+2?\nA) 4\nB) 5').questions[0].context).toBeUndefined();
});
it('offers passage-first and repeated context without losing text, overlapping options or changing answers',()=>{
 for(const mode of ['before','repeat'] as const){
  const p=newProject();p.source=source;p.mcqPassageMode=mode;
  const {project}=createMCQDeck(p,templates),mcqs=project.slides.filter(s=>s.layout==='mcq');
  expect(mcqs).toHaveLength(4);expect(mcqs.map(s=>s.correctOption)).toEqual([1,2,3,0]);
  let contextText='';
  project.slides.forEach((s,index)=>{
   const resolved=resolveSlide(project,s,templates,index);expect(resolved.warnings).toEqual([]);
   if(s.layout==='mcq'){
    contextText+=' '+(s.mcqContext?.text||'');
    if(mode==='repeat'||s===mcqs[0])expect(compact(contextText)).toBe(compact(source.slice(0,source.indexOf(questions))));
    contextText='';
    const context=resolved.elements.find(e=>e.id==='passage'),question=resolved.elements.find(e=>e.id==='question')!;
    if(context)expect(question.y).toBeGreaterThan(context.y+context.h);
   }else contextText+=' '+s.text;
  });
  expect(project.slides.map(s=>s.text).join('\n')).toContain('ध्यानपूर्वक');
  if(mode==='before')expect(project.slides.filter(s=>s.layout!=='mcq').length).toBeLessThan(4);
 }
});
it('places a short shared passage directly above every MCQ in repeat mode',()=>{
 const p=newProject();p.source='Directions (1-2):\nInput: 8 2 6 4\n1. Which is first?\nA) 8\nB) 4\n2. Which is last?\nA) 8\nB) 4';p.mcqPassageMode='repeat';
 const {project}=createMCQDeck(p,templates);expect(project.slides).toHaveLength(2);for(const s of project.slides)expect(s.mcqContext?.text).toBe('Directions (1-2):\nInput: 8 2 6 4');
});
it('saves the selected placement and shared content in project backups',async()=>{
 const p=newProject();p.source=source;p.mcqPassageMode='repeat';const {project}=createMCQDeck(p,templates);
 const zip=await exportProject(project),restored=await importProject(new File([await zip.arrayBuffer()],'project.zip'));
 expect(restored.mcqPassageMode).toBe('repeat');expect(restored.slides.map(s=>s.mcqContext)).toEqual(project.slides.map(s=>s.mcqContext));
});

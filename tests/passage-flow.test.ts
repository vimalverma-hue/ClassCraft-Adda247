import {it,expect} from 'vitest';
import fs from 'node:fs';
import {newProject,type Project,type TemplateSet} from '../src/model';
import {extractMCQs} from '../src/mcq';
import {createMCQDeck} from '../src/mcqSlides';
import {autoFlowPassages,styleWithPassageFlow} from '../src/passageFlow';
import {resolveSlide} from '../src/layout';
import {contentGeometry} from '../src/parser';
import {ensureClassSlides} from '../src/classSlides';
import {exportProject,importProject} from '../src/storage';
import {exportDeck} from '../src/exporter';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const source=fs.readFileSync('tests/fixtures/twelve-persons.txt','utf8');
const compact=(s:string)=>s.replace(/\s+/g,' ').trim();
const deck=(mode:'before'|'repeat'='repeat')=>createMCQDeck({...newProject(),source,mcqPassageMode:mode},templates).project;
function resize(p:Project,size:number,all=true,selected=p.slides[0].id){return autoFlowPassages(styleWithPassageFlow(p,selected,all,{size}),templates);}
function check(p:Project){
 const qs=p.slides.filter(s=>s.layout==='mcq');expect(qs).toHaveLength(3);
 expect(qs.map(s=>s.text.match(/^Q\d/)?.[0])).toEqual(['Q1','Q2','Q3']);
 const groups=[...new Set(p.slides.flatMap(s=>s.passageFlow?[s.passageFlow.groupId]:[]))];
 for(const group of groups){const members=p.slides.filter(s=>s.passageFlow?.groupId===group),text=members.map(s=>s.layout==='mcq'?s.mcqContext?.text||'':s.text).join(' ');expect(compact(text)).toBe(compact(members[0].passageFlow!.context.text));}
 expect(p.slides.flatMap((s,i)=>resolveSlide(p,s,templates,i).warnings)).toEqual([]);
}
it('includes the supplied directions, complete passage, Q1–Q3 and all five options',()=>{
 const {questions}=extractMCQs(source);expect(questions.map(q=>q.number)).toEqual(['1','2','3']);
 expect(questions.map(q=>q.options.length)).toEqual([5,5,5]);expect(questions.map(q=>q.correctOption)).toEqual([undefined,undefined,undefined]);
 for(const q of questions){expect(q.context?.text).toContain('Directions (1-3):');expect(q.context?.text).toContain('Both Austin and Ella live in the same flat.');expect(q.context?.text).toContain('Alexis and Alex live');}
 check(deck());
});
it('always puts exactly one question on each MCQ slide when no passage is supplied',()=>{
 for(const mode of ['before','repeat'] as const){const p=deck(mode),sourceOnly=source.slice(source.indexOf('Q1.'));const result=createMCQDeck({...p,source:sourceOnly},templates).project;expect(result.slides).toHaveLength(3);for(const s of result.slides){expect(s.layout).toBe('mcq');expect(s.blocks.filter(b=>b.kind==='question')).toHaveLength(1);expect(s.text.match(/^Q\d\./gm)).toHaveLength(1);expect(s.mcqContext).toBeUndefined();}expect(autoFlowPassages(result,templates).slides).toHaveLength(3);}
});
it('fills each non-final passage page instead of reserving a large tail for the MCQ',()=>{
 const p=resize(deck(),34);check(p);
 const group=p.slides[0].passageFlow!.groupId,pages=p.slides.filter(s=>s.passageFlow?.groupId===group&&s.layout==='steps');expect(pages.length).toBeGreaterThan(1);
 for(const s of pages.slice(0,-1)){const e=resolveSlide(p,s,templates,0).elements.find(e=>e.id==='body')!,g=contentGeometry(p,s);expect(e.lines!.length*e.size!*2*e.lineHeight!).toBeGreaterThan(g.h-e.size!*4*e.lineHeight!);}
});
it('merges continuations on shrink and splits them again on grow in both modes',()=>{
 for(const mode of ['before','repeat'] as const){const large=resize(deck(mode),34),small=resize(large,20),again=resize(small,34);expect(small.slides.length).toBeLessThan(large.slides.length);expect(again.slides.length).toBe(large.slides.length);check(small);check(again);expect(again.slides.filter(s=>s.layout==='mcq').map(s=>s.id)).toEqual(large.slides.filter(s=>s.layout==='mcq').map(s=>s.id));expect(autoFlowPassages(again,templates)).toBe(again);}
});
it('reflows just the selected logical passage and preserves other questions',()=>{
 const p=resize(deck(),34),group=p.slides[0].passageFlow!.groupId,other=p.slides.filter(s=>s.passageFlow?.groupId!==group),selected=p.slides[1].id,next=resize(p,20,false,selected);
 expect(next.slides.filter(s=>s.passageFlow?.groupId===group).length).toBeLessThan(p.slides.filter(s=>s.passageFlow?.groupId===group).length);
 expect(next.slides.filter(s=>s.passageFlow?.groupId!==group)).toEqual(other);check(next);
});
it('keeps inline passage edits, MCQ edits, answers and added objects through a merge',()=>{
 const p=resize(deck('before'),34),pages=p.slides.filter(s=>s.layout==='steps'),last=pages.at(-1)!,q=p.slides.find(s=>s.layout==='mcq')!;
 last.edits.body=last.text.replace('Both Austin and Ella','Both Ella and Austin');last.notes='My note';last.textBoxes=[{id:'textbox-custom',text:'Keep me',x:20,y:20,w:200,h:80,size:20,bold:false,font:'Noto Sans',color:'',align:'left',lineHeight:1.2}];
 q.correctOption=2;q.answerReveal=true;q.edits.question='Q1. Edited question?';q.edits['option-2']='C. Edited option';q.edits.heading='Edited header';
 const next=resize(p,20);check(next);
 const kept=next.slides.find(s=>s.id===q.id)!;expect(kept.correctOption).toBe(2);expect(kept.edits).toEqual(q.edits);
 expect(next.slides.map(s=>s.text+' '+s.mcqContext?.text).join(' ')).toContain('Both Ella and Austin');expect(next.slides.flatMap(s=>s.textBoxes||[]).map(b=>b.text)).toContain('Keep me');expect(next.slides.map(s=>s.notes).join(' ')).toContain('My note');
});
it('retains the same full flow after a project backup and restore, with fixed slides intact',async()=>{
 const p=ensureClassSlides(resize(deck('before'),34)),blob=await exportProject(p),restored=await importProject(new File([await blob.arrayBuffer()],'project.zip')),next=ensureClassSlides(resize(restored,20));check(next);expect(next.slides.slice(0,2).map(s=>s.fixedSlot)).toEqual(['welcome','thumbnail']);expect(next.slides.at(-1)?.fixedSlot).toBe('closing');expect(next.slides.length).toBeLessThan(p.slides.length);
});
it('upgrades legacy hard-wrapped passages and restores directions without changing questions',()=>{
 const p=deck('before'),legacy={...p,slides:p.slides.map(s=>({...s,passageFlow:undefined,text:s.layout==='steps'?s.text.replace(/^Directions[^\n]+\n/,''):s.text}))};
 const next=autoFlowPassages(legacy,templates);check(next);expect(next.slides[0].passageFlow?.context.text).toContain('Directions (1-3)');expect(next.slides.filter(s=>s.layout==='mcq').map(s=>s.id)).toEqual(p.slides.filter(s=>s.layout==='mcq').map(s=>s.id));expect(resize(next,20).slides.length).toBeLessThan(resize(next,34).slides.length);
});
it('leaves locked passage groups unchanged',()=>{
 const p=deck();p.slides[0].locked=true;const changed=styleWithPassageFlow(p,p.slides[0].id,true,{size:34}),next=autoFlowPassages(changed,templates),group=p.slides[0].passageFlow!.groupId;expect(next.slides.filter(s=>s.passageFlow?.groupId===group)).toEqual(changed.slides.filter(s=>s.passageFlow?.groupId===group));
});
it('does not drop duplicated questions or restore a deleted continuation',()=>{
 const p=resize(deck('before'),34),q=p.slides.find(s=>s.layout==='mcq')!,at=p.slides.indexOf(q),copy={...structuredClone(q),id:'duplicate-question'};
 const duplicate={...p,slides:[...p.slides.slice(0,at+1),copy,...p.slides.slice(at+1)]};expect(autoFlowPassages(duplicate,templates).slides.filter(s=>s.layout==='mcq')).toHaveLength(4);
 const deleted={...p,slides:p.slides.filter(s=>s.id!==p.slides[0].id)},next=resize(deleted,20);expect(next.slides.map(s=>s.id)).not.toContain(p.slides[0].id);expect(next.slides.filter(s=>s.layout==='steps')).toHaveLength(deleted.slides.filter(s=>s.layout==='steps').length);
});
it('exports exactly the preview passage pages and all three editable MCQs after reflow',async()=>{
 const prior=(globalThis as any).document;(globalThis as any).document={fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})};
 try{
  const t=structuredClone(templates);for(const variant of ['dark','light'] as const)for(const s of t[variant].slides)for(const item of s.items)if(item.src)item.src='data:image/jpeg;base64,'+fs.readFileSync('public'+item.src).toString('base64');
  for(const size of [34,20]){
   const p=resize(deck('before'),size);check(p);
   const blob=await exportDeck(p,t,{format:'editable',range:'all',answers:false,notes:false,clickAnswers:true},()=>{}),bytes=await blob.arrayBuffer(),zip=await JSZip.loadAsync(bytes),dom=new JSDOM().window;
   expect(Object.keys(zip.files).filter(key=>/^ppt\/slides\/slide\d+\.xml$/.test(key))).toHaveLength(p.slides.length);
   let all='';for(const [i,s] of p.slides.entries()){
    const xml=await zip.file(`ppt/slides/slide${i+1}.xml`)!.async('string'),doc=new dom.DOMParser().parseFromString(xml,'application/xml'),text=compact([...doc.getElementsByTagNameNS('*','t')].map(n=>n.textContent).join(' '));expect(doc.querySelector('parsererror')).toBeNull();
    const preview=resolveSlide(p,s,t,i).elements.filter(e=>e.id==='body'||e.id==='passage'||e.id==='question'||e.id.startsWith('option-'));
    for(const element of preview)expect(text).toContain(compact(element.text!));
    expect((text.match(/Q[123]\./g)||[]).length).toBe(s.layout==='mcq'?1:0);all+=' '+text;
   }
   expect(all).toContain('Directions (1-3):');expect(all.replace(/Type Your Text Here|Passage · \d+\/\d+/g,'').replace(/\s+/g,' ')).toContain('Both Austin and Ella live in the same flat.');expect(all).toContain('E. Flat A-Floor 3');
   fs.mkdirSync('test-output',{recursive:true});fs.writeFileSync(`test-output/twelve-persons-${size}.pptx`,Buffer.from(bytes));
  }
 }finally{(globalThis as any).document=prior;}
});

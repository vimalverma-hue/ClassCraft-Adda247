import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import JSZip from 'jszip';
import {blankSlide,newProject,type TemplateSet} from '../src/model';
import {resolveSlide} from '../src/layout';
import {createTeachingSpace,canCreateTeachingSpace,createAllTeachingSpaces} from '../src/teachingSpace';
import {ensureClassSlides} from '../src/classSlides';
import {autoFlowTheory} from '../src/theoryFlow';
import {autoFlowAsIs} from '../src/asIsContent';
import {exportDeck} from '../src/exporter';
import {exportProject,importProject} from '../src/storage';
import {editSelectedContent} from '../src/contentActions';
import {replaceInlineText} from '../src/inlineEditing';
const t=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
function sample(mode='theory',order:'hi-first'|'en-first'='hi-first'){
 const p=newProject();p.theme.mode='custom';p.style={...p.style,contentPlacement:'side-by-side',questionLanguageOrder:order};
 p.slides=[{...blankSlide(),name:'Original passage',layout:mode==='theory'?'theory':'steps',theory:mode==='theory'?{title:''}:undefined,preserveSource:mode==='as-is',text:'पहला बिंदु।\nFirst point.\n\nदूसरा बिंदु।\nSecond point.'}];return ensureClassSlides(p);
}
it.each(['theory','as-is','steps'])('duplicates %s directly below with only the left lane, preserving its exact geometry and the source',mode=>{
 for(const order of ['hi-first','en-first'] as const){const p=sample(mode,order),s=p.slides[2],r=resolveSlide(p,s,t,2),right=r.elements.find(e=>e.kind==='text'&&e.editable&&e.x>960)!;
  const next=createTeachingSpace(p,s.id,r,right),copy=next.project.slides[3],view=resolveSlide(next.project,copy,t,3);
  expect(next.project.slides).toHaveLength(p.slides.length+1);expect(next.project.slides[2]).toBe(s);expect(next.focus).toBe(copy.id);expect(copy.id).not.toBe(s.id);expect(next.project.slides[4]).toBe(p.slides[3]);
  const content=r.elements.filter(e=>e.kind==='text'&&/^(body|theory-)/.test(e.id)),left=content.filter(e=>e.x<960);
  expect(left.length).toBeGreaterThan(0);expect(view.elements.filter(e=>content.some(c=>c.id===e.id))).toEqual(left);
  expect(canCreateTeachingSpace(copy,view,left[0])).toBe(false);expect(autoFlowTheory(autoFlowAsIs(next.project)).slides.find(s=>s.id===copy.id)).toEqual(copy);
  const item=view.elements.find(e=>e.inlineEdit&&e.id!=='heading')!,edited=editSelectedContent(copy,item,replaceInlineText(item,item.inlineEdit!.text.replace(order==='hi-first'?'पहला':'First',order==='hi-first'?'नया':'Edited')));
  expect(resolveSlide(next.project,edited,t,3).elements.some(e=>e.text?.includes(order==='hi-first'?'नया':'Edited'))).toBe(true);
 }
});
it('does not create copies from MCQs, covers, locked text, or stacked paragraphs',()=>{
 const p=sample(),s=p.slides[2],r=resolveSlide(p,s,t,2),e=r.elements.find(e=>e.editId==='theory-item-0')!;
 for(const candidate of [{...s,layout:'mcq' as const},{...s,locked:true},{...s,lockedElements:[e.editId!]},{...s,fixedSlot:'welcome' as const}])expect(canCreateTeachingSpace(candidate,r,e)).toBe(false);
 expect(canCreateTeachingSpace(s,{...r,elements:r.elements.filter(e=>e.id!=='language-divider')},e)).toBe(false);
});
it('retains a left-only teaching space in backups and editable PPT export',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{const p=sample(),s=p.slides[2],r=resolveSlide(p,s,t,2),e=r.elements.find(e=>e.editId==='theory-item-0')!,next=createTeachingSpace(p,s.id,r,e).project;
  const restored=await importProject(new File([await(await exportProject(next)).arrayBuffer()],'teaching-space.zip'));expect(restored.slides[3].teachingSpace).toBe(true);
  const zip=await JSZip.loadAsync(await(await exportDeck({...restored,slides:[restored.slides[2],restored.slides[3]]},t,{format:'editable',range:'all',answers:false,notes:false,clickAnswers:true},()=>{})).arrayBuffer());
  const original=await zip.file('ppt/slides/slide1.xml')!.async('string'),copy=await zip.file('ppt/slides/slide2.xml')!.async('string');
  expect(original).toContain('First point.');expect(copy).not.toContain('First point.');expect(copy).not.toContain('Second point.');expect(copy).toContain('पहला');expect(copy).toContain('दूसरा');expect(copy).toContain('cx="12700"');
 }finally{vi.unstubAllGlobals();}
});

it('creates all paragraph teaching spaces once in order, skips MCQs and locked slides, and keeps the original content',()=>{
 const p=sample(),s=p.slides[2];p.slides.splice(3,0,{...s,id:'other',style:{questionLanguageOrder:'en-first'}},{...s,id:'locked',locked:true},{...s,id:'mcq',layout:'mcq',text:'Q1. Question?\nA. One\nB. Two'},{...s,id:'stacked',style:{contentPlacement:'stacked'}});
 const original=structuredClone(p),next=createAllTeachingSpaces(p,s.id,(s,i)=>resolveSlide(p,s,t,i));expect(next.count).toBe(2);expect(p).toEqual(original);
 expect(next.project.slides[2]).toBe(s);expect(next.project.slides[3].teachingSpaceSource).toBe(s.id);expect(next.project.slides[4].id).toBe('other');expect(next.project.slides[5].teachingSpaceSource).toBe('other');expect(next.focus).toBe(next.project.slides[3].id);
 const again=createAllTeachingSpaces(next.project,s.id,(s,i)=>resolveSlide(next.project,s,t,i));expect(again.count).toBe(0);expect(again.project).toBe(next.project);
});

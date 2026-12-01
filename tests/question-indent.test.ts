import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {blankSlide,newProject,type TemplateSet} from '../src/model';
import {resolveSlide} from '../src/layout';
import {questionLines} from '../src/questionLayout';
import {measure} from '../src/parser';
import {placeText} from '../src/textPlacement';
import {exportDeck} from '../src/exporter';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const text='Q3. निम्नलिखित में से कौन सा संयोजन सत्य है?\nWhich of the following combination is true?';
it.each(['hi-first','en-first'] as const)('aligns both %s question languages after the number, including wraps and scaled text',order=>{
 const p=newProject();p.style.questionLanguageOrder=order;p.slides=[{...blankSlide(),layout:'mcq',text:text+'\nA. Yes\nB. No'}];
 const r=resolveSlide(p,p.slides[0],templates,0),e=r.elements.find(e=>e.id==='question')!;
 expect(e.questionInset).toBe(measure('Q3. ',e.size!,e.font!,e.bold,e));expect(e.lines).toHaveLength(2);
 expect(e.lines![0]).toMatch(/^Q3\. \S/);expect(e.lines![1]).not.toMatch(/^\s|^Q/);
 const resized=placeText(e,{dx:10,dy:0,scale:.8});expect(resized.questionInset).toBeCloseTo(e.questionInset!*.8);
 const q=questionLines(text,400,26,'Kokila',true);expect(q.lines.length).toBeGreaterThan(2);
 q.lines.forEach((line,i)=>expect(measure(line,26,'Kokila',true)+(i?q.questionInset!:0)).toBeLessThanOrEqual(400));
 expect(r.elements.find(e=>e.id==='option-0')!.y).toBeGreaterThanOrEqual(e.y+e.h);
});
it('exports a native hanging indent with the same width while keeping the question in one editable box',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{
  const p=newProject();p.theme.mode='custom';p.slides=[{...blankSlide(),layout:'mcq',text:text+'\nA. Yes\nB. No',textPlacements:{question:{dx:30,dy:20,scale:.8}}}];
  const q=resolveSlide(p,p.slides[0],templates,0).elements.find(e=>e.id==='question')!,blob=await exportDeck(p,templates,{format:'editable',range:'all',answers:false,notes:false},()=>{});
  const zip=await JSZip.loadAsync(await blob.arrayBuffer()),doc=new JSDOM(await zip.file('ppt/slides/slide1.xml')!.async('string'),{contentType:'text/xml',url:'http://localhost/'}).window.document;
  const boxes=[...doc.getElementsByTagNameNS('*','sp')].filter(s=>s.getElementsByTagNameNS('*','cNvPr')[0]?.getAttribute('name')==='ClassSlide Text question');expect(boxes).toHaveLength(1);
  const paragraphs=[...boxes[0].getElementsByTagNameNS('*','pPr')];expect(paragraphs).toHaveLength(q.lines!.length);
  const inset=Math.round(q.questionInset!*6350);paragraphs.forEach((p,i)=>{expect(p.getAttribute('marL')).toBe(String(inset));expect(p.getAttribute('indent')).toBe(String(i?0:-inset));});
  expect(boxes[0].textContent).toContain('निम्नलिखित');expect(boxes[0].textContent).toContain('Which of the following');
 }finally{vi.unstubAllGlobals();}
});

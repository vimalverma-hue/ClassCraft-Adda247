import {expectContentElement} from './content-export-assertions';
import {auditSources} from '../src/parser';
import {it,expect,vi} from 'vitest';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {exportDeck} from '../src/exporter';
import fs from 'node:fs';
import {newProject,blankSlide,type TemplateSet} from '../src/model';
import {createAsIsSlides,autoFlowAsIs} from '../src/asIsContent';
import {autoFlowTheory} from '../src/theoryFlow';
import {paginateTheory,theoryContent} from '../src/theory';
import {resolveSlide} from '../src/layout';
import {shiftContentToNext,editSelectedContent,selectedContentText} from '../src/contentActions';
import {fitSlideText} from '../src/autoFitText';
import {styleWithPassageFlow} from '../src/passageFlow';
import {contentUnits} from '../src/bilingualContent';
const t=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const pair=(n:number)=>`यह बिंदु ${n} विद्यार्थियों को विषय समझाता है।\n\nThis point ${n} explains the topic to the students.`;
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgQIAKkZzlgAAAABJRU5ErkJggg==';
function setup(){const p=newProject();p.theme.mode='custom';p.style.size=20;p.style.contentPlacement='side-by-side';p.source=[0,1,2].map(pair).join('\n\n');p.assets.pic={id:'pic',name:'Diagram',data:png,width:200,height:140};return p;}
it('recognizes blank-separated and tight alternating translations in both content layouts',()=>{
 for(const layout of ['raw','theory'])for(const separator of ['\n','\n\n']){
  let p=setup();const text=p.source.replace(/\n\n/g,separator);p.slides=layout==='theory'?paginateTheory(p,{...blankSlide(),layout:'theory',theory:{title:''},text}):createAsIsSlides({...p,source:text}).slides;
  const r=resolveSlide(p,p.slides[0],t,0);expect(r.elements.some(e=>e.id==='language-divider')).toBe(true);expect(r.warnings).toEqual([]);
  const left=r.elements.find(e=>e.text?.includes('बिंदु 1'))!,right=r.elements.find(e=>e.text?.includes('point 1'))!;expect(left.y).toBe(right.y);expect(right.x).toBeGreaterThan(left.x);
 }
});
it('moves a selected As-is pair, following content and its image; an explicit break survives later shrinking',()=>{
 let p=createAsIsSlides(setup());p.slides[0].images=[{id:'picture',assetId:'pic',wrapText:true,autoPlacement:true,contentAnchor:'This point 1 explains the topic to the students.',placement:{x:860,y:420,w:200,h:140,fit:'contain'}}];p=autoFlowAsIs(p);
 const original=p.slides[0],selected=resolveSlide(p,original,t,0).elements.find(e=>e.contentIndex===1)!;
 const result=shiftContentToNext(p,original.id,selected,t);p=result.project;
 expect(p.slides).toHaveLength(2);expect(p.slides[0].text).toContain('point 0');expect(p.slides[0].text).not.toContain('point 1');expect(p.slides[1].text).toContain('point 1');expect(p.slides[1].text).toContain('बिंदु 1');expect(p.slides[1].images).toHaveLength(1);expect(p.slides[0].images).toHaveLength(0);
 p=autoFlowAsIs(styleWithPassageFlow(p,result.focus,true,{size:15}));expect(p.slides).toHaveLength(2);expect(p.slides[1].images).toHaveLength(1);expect(auditSources(p).missing).toEqual([]);
 for(const s of p.slides)expect(resolveSlide(p,s,t,0).warnings).toEqual([]);
});
it('moves a theory pair without losing a following section or restoring the old cached source',()=>{
 let p=setup();p.slides=paginateTheory(p,{...blankSlide(),layout:'theory',theory:{title:'शीर्षक\nHeading'},text:p.source});const second={...blankSlide(),layout:'theory' as const,theory:{title:'Other topic'},text:'An unrelated topic.'};p.slides.push(second);
 const s=p.slides[0],e=resolveSlide(p,s,t,0).elements.find(e=>e.id==='theory-item-1')!;p=shiftContentToNext(p,s.id,e,t).project;p=autoFlowTheory(p);
 expect(theoryContent(p.slides[0])).toHaveLength(1);expect(theoryContent(p.slides[1])).toHaveLength(2);expect(p.slides.at(-1)!.id).toBe(second.id);expect(p.slides.flatMap(theoryContent).join(' ').match(/point 1/g)).toHaveLength(1);
});
it('edits just the clicked paired paragraph instead of injecting the whole page into a wrapped fragment',()=>{
 const p=createAsIsSlides(setup()),s=p.slides[0],e=resolveSlide(p,s,t,0).elements.find(e=>e.contentIndex===1)!;
 expect(selectedContentText(s,e)).toContain('point 1');expect(selectedContentText(s,e)).not.toContain('point 0');const edited=editSelectedContent(s,e,selectedContentText(s,e).replace('point 1','edited point 1'));
 const next=autoFlowAsIs({...p,slides:[edited]});expect(next.slides.map(s=>s.text).join(' ')).toContain('edited point 1');expect(contentUnits(next.slides[0].text)).toHaveLength(3);
});
it('automatically uses the largest fitting font above 15pt, with the same saved size for preview/export',()=>{
 const p=setup(),s={...blankSlide(),layout:'theory' as const,theory:{title:''},text:[0,1,2,3,4,5].map(pair).join('\n\n'),style:{size:38}};
 expect(resolveSlide(p,s,t,0).warnings.length).toBeGreaterThan(0);const fit=fitSlideText(p,s,t);expect(fit.style.size).toBeLessThan(38);expect(fit.style.size).toBeGreaterThanOrEqual(15);expect(resolveSlide(p,fit,t,0).warnings).toEqual([]);
});
it('moves an MCQ as a complete question, including all options and the correct answer',()=>{
 const p=setup(),s={...blankSlide(),layout:'mcq' as const,text:'Q.1 Choose?\nA. First\nB. Second',correctOption:1};p.slides=[s];const e=resolveSlide(p,s,t,0).elements.find(e=>e.id==='option-0')!;const r=shiftContentToNext(p,s.id,e,t);expect(r.project.slides[0].layout).toBe('blank');expect(r.project.slides[1].text).toBe(s.text);expect(r.project.slides[1].correctOption).toBe(1);
});

it('exports manually shifted bilingual content with the fitted fonts and image coordinates',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{let p=createAsIsSlides(setup());p.slides[0].images=[{id:'picture',assetId:'pic',wrapText:true,autoPlacement:true,contentAnchor:'This point 1 explains the topic to the students.',placement:{x:860,y:420,w:200,h:140,fit:'contain'}}];p=autoFlowAsIs(p);const first=p.slides[0],e=resolveSlide(p,first,t,0).elements.find(e=>e.contentIndex===1)!;p=shiftContentToNext(p,first.id,e,t).project;
 const zip=await JSZip.loadAsync(await(await exportDeck(p,t,{format:'editable',range:'all',answers:false,notes:false,clickAnswers:true},()=>{})).arrayBuffer());
 for(let i=0;i<p.slides.length;i++){const r=resolveSlide(p,p.slides[i],t,i),xml=await zip.file('ppt/slides/slide'+(i+1)+'.xml')!.async('string'),d=new JSDOM(xml,{contentType:'text/xml'}).window.document;
  for(const e of r.elements.filter(e=>e.id.startsWith('body')||e.id==='picture')){if(e.kind==='text'){expectContentElement(d,e);continue;}const name=e.kind==='image'?'ClassSlide Content Image '+e.id:'ClassSlide Text '+e.id,node=[...d.getElementsByTagNameNS('*','cNvPr')].find(n=>n.getAttribute('name')===name)!;expect(node).toBeTruthy();const shape=node.parentElement!.parentElement!,off=shape.getElementsByTagNameNS('*','off')[0];expect(Number(off.getAttribute('x'))/6350).toBeCloseTo(e.x,1);expect(Number(off.getAttribute('y'))/6350).toBeCloseTo(e.y,1);if(e.kind==='text')expect([...shape.getElementsByTagNameNS('*','rPr')].some(run=>Number(run.getAttribute('sz'))===Math.round(e.size!*100))).toBe(true);}
 }
 }finally{vi.unstubAllGlobals();}
});

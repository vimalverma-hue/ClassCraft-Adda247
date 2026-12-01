import {it,expect} from 'vitest';
import fs from 'node:fs';
import {newProject,blankSlide,type TemplateSet,type Project} from '../src/model';
import {createAsIsSlides,autoFlowAsIs} from '../src/asIsContent';
import {resolveSlide} from '../src/layout';
import {contentUnits} from '../src/bilingualContent';
import {bilingualPair} from '../src/questionOrder';
import {contentGeometry} from '../src/parser';
import {styleWithPassageFlow} from '../src/passageFlow';
import {editSelectedContent,shiftContentToPrevious,canShiftPrevious,shiftContentToNext} from '../src/contentActions';
import {replaceInlineText} from '../src/inlineEditing';
import {reflowChanges} from '../src/reflowChanges';
import {createPreviewResolver} from '../src/previewCache';
import {autoFlowTheory} from '../src/theoryFlow';
import {flowMCQContent} from '../src/mcqFlow';
import {autoFitText} from '../src/autoFitText';
const t=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const pairs=Array.from({length:8},(_,i)=>`विषय ${i} में एक व्यक्ति ने सात वस्तुएं ऑर्डर कीं। वे सोमवार से रविवार के बीच अलग दिनों में मिलीं।\nTopic ${i} describes seven things ordered by a person and delivered on different days from Monday to Sunday.`);
function setup(){const p=newProject();p.theme.mode='custom';p.source=pairs.join('\n\n');p.style={...p.style,size:28,contentPlacement:'side-by-side'};p.assets.pic={id:'pic',name:'Diagram',data:'data:image/png;base64,abc',width:200,height:180};return p;}
function assertPairs(p:Project){
 for(const s of p.slides){const r=resolveSlide(p,s,t,0),g=contentGeometry(p,s),text=r.elements.filter(e=>e.editId==='body');expect(r.warnings).toEqual([]);expect(Math.min(...text.map(e=>e.y))).toBe(g.y);
  for(const value of contentUnits(s.text)){const pair=bilingualPair(value)!;expect(pair).toBeTruthy();expect(pair.hi.match(/विषय (\d+)/)?.[1]).toBe(pair.en.match(/Topic (\d+)/)?.[1]);}
  for(const index of new Set(text.map(e=>e.contentIndex))){const same=text.filter(e=>e.contentIndex===index),left=same.filter(e=>e.x<960),right=same.filter(e=>e.x>=960);expect(left.length).toBeGreaterThan(0);expect(right.length).toBeGreaterThan(0);expect(Math.min(...left.map(e=>e.y))).toBe(Math.min(...right.map(e=>e.y)));}
  for(const image of s.images||[])for(const e of text){const b=image.placement;expect(e.x<b.x+b.w&&e.x+e.w>b.x&&e.y<b.y+b.h&&e.y+e.h>b.y).toBe(false);}
 }
}
it('starts both languages at the top and preserves whole matching paragraph pairs across pages, images, and order changes',()=>{
 let p=createAsIsSlides(setup());p.slides[0].images=[{id:'image-example',assetId:'pic',wrapText:true,contentAnchor:pairs[0],placement:{x:860,y:430,w:200,h:180,fit:'contain'}}];p=autoFlowAsIs(p);assertPairs(p);
 for(const order of ['en-first','hi-first'] as const){p=autoFlowAsIs(styleWithPassageFlow(p,p.slides[0].id,true,{questionLanguageOrder:order}));assertPairs(p);const e=resolveSlide(p,p.slides[0],t,0).elements.find(e=>e.editId==='body')!;expect(e.text).toContain(order==='en-first'?'Topic':'विषय');}
 p=autoFlowAsIs(styleWithPassageFlow(p,p.slides[0].id,true,{size:15}));assertPairs(p);expect(p.slides[0].images).toHaveLength(1);
 p=autoFlowAsIs(styleWithPassageFlow(p,p.slides[0].id,true,{contentPlacement:'stacked',questionLanguageOrder:'en-first'}));expect(resolveSlide(p,p.slides[0],t,0).elements.find(e=>e.editId==='body')!.text).toMatch(/^• Topic/);
});
it('edits only a wrapped English fragment and keeps its Hindi, siblings and associated image',()=>{
 let p=createAsIsSlides(setup());p.slides[0].images=[{id:'image-example',assetId:'pic',wrapText:true,contentAnchor:pairs[0],placement:{x:860,y:200,w:200,h:180,fit:'contain'}}];p=autoFlowAsIs(p);const s=p.slides[0],e=resolveSlide(p,s,t,0).elements.find(e=>e.editId==='body'&&e.text?.includes('Topic 0'))!;
 expect(e.inlineEdit).toBeTruthy();const edited=editSelectedContent(s,e,replaceInlineText(e,e.inlineEdit!.text.replace('Topic 0','Edited topic 0')));expect(edited.edits.body).toContain('विषय 0');expect(edited.edits.body).toContain('Edited topic 0');expect(edited.images![0].contentAnchor).toContain('Edited topic 0');
 const moved=shiftContentToNext({...p,slides:[edited,...p.slides.slice(1)]},s.id,e,t).project;expect(moved.slides[1].images?.some(image=>image.id==='image-example')).toBe(true);
});
it('moves only the selected pair and its image back, retaining following pairs and preventing cover moves',()=>{
 const p=setup();p.source=pairs.slice(0,3).join('\n\n');p.style.size=20;let deck=createAsIsSlides(p),s=deck.slides[0],e=resolveSlide(deck,s,t,0).elements.find(e=>e.contentIndex===1)!;deck=shiftContentToNext(deck,s.id,e,t).project;s=deck.slides[1];s.images=[{id:'image-example',assetId:'pic',wrapText:true,contentAnchor:pairs[1],placement:{x:860,y:430,w:200,h:180,fit:'contain'}}];e=resolveSlide(deck,s,t,1).elements.find(e=>e.contentIndex===0)!;
 deck=shiftContentToPrevious(deck,s.id,e,t).project;expect(deck.slides[0].text).toContain('Topic 1');expect(deck.slides[0].text).toContain('विषय 1');expect(deck.slides[0].images).toHaveLength(1);expect(deck.slides[1].text).toContain('Topic 2');expect(deck.slides[1].text).not.toContain('Topic 1');expect(canShiftPrevious(deck,deck.slides[0].id,e)).toBe(false);
});
it('reflows only an affected content chain and reuses unrelated preview objects in a large deck',()=>{
 let p=createAsIsSlides(setup());const group=p.slides.length;p.slides.push(...Array.from({length:120},(_,i)=>({...blankSlide(),layout:'mcq' as const,mcqOnly:true,text:`Q${i+1}. Choose the correct option?\nA. First\nB. Second\nC. Third\nD. Fourth`})));
 const resolve=createPreviewResolver(),before=resolve(p,t),changed={...p,slides:p.slides.map((s,i)=>i? s:{...s,images:[{id:'image-example',assetId:'pic',wrapText:true,placement:{x:860,y:430,w:200,h:180,fit:'contain' as const}}]})};
 const start=performance.now(),next=reflowChanges(changed,p,t),after=resolve(next,t),incrementalMs=performance.now()-start;
 const fullStart=performance.now(),full=autoFlowTheory(autoFlowAsIs(flowMCQContent(autoFitText(changed,t,p),t)));full.slides.forEach((s,i)=>resolveSlide(full,s,t,i));const fullMs=performance.now()-fullStart;
 expect(next.slides.map(s=>s.text)).toEqual(full.slides.map(s=>s.text));for(let i=group;i<p.slides.length;i++){const at=next.slides.findIndex(s=>s.id===p.slides[i].id);expect(next.slides[at]).toBe(p.slides[i]);expect(after[at]).toBe(before[i]);}
 console.log(JSON.stringify({benchmark:'image move, 120 unrelated questions',incrementalMs:Math.round(incrementalMs),fullMs:Math.round(fullMs)}));
});

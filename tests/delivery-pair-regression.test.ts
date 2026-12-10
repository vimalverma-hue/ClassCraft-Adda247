import {expectContentElement,readContentFragments} from './content-export-assertions';
import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {newProject,blankSlide} from '../src/model';
import {deliveryPairs,deliverySource,shiftedDeliverySource} from './fixtures/delivery-paragraphs';
import {createAsIsSlides,autoFlowAsIs} from '../src/asIsContent';
import {createTheorySlides,theoryLayout,paginateTheory} from '../src/theory';
import {asIsLayout} from '../src/asIsLayout';
import {contentUnits} from '../src/bilingualContent';
import {contentGeometry} from '../src/parser';
import {autoFlowTheory} from '../src/theoryFlow';
import {styleWithPassageFlow} from '../src/passageFlow';
import {resolveSlide} from '../src/layout';
import {exportDeck} from '../src/exporter';
import type {Project,TemplateSet} from '../src/model';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const compact=(v:string)=>v.replace(/[\s*]/g,'');
it.each([['bold paste',deliverySource],['shifted breaks',shiftedDeliverySource]])('keeps the actual delivery paragraphs aligned with their translations: %s',(_,source)=>{
 const units=contentUnits(source,true);expect(units).toHaveLength(4);for(const [i,pair] of deliveryPairs.entries()){expect(compact(units[i])).toContain(compact(pair.en));expect(compact(units[i])).toContain(compact(pair.hi));}
 const p=newProject();p.source=source;p.style={...p.style,contentPlacement:'side-by-side',questionLanguageOrder:'en-first',size:20,titleSize:24,lineHeight:1.3};
 for(const kind of ['as-is','theory','existing-theory']){
  const slides=kind==='as-is'?createAsIsSlides(p).slides:kind==='theory'?createTheorySlides(p,'theory-paragraphs').slides:paginateTheory(p,{...blankSlide(),layout:'theory',theory:{title:''},text:source});
  for(const pair of deliveryPairs){const en=slides.findIndex(s=>compact(s.text+' '+s.theory?.title).includes(compact(pair.en))),hi=slides.findIndex(s=>compact(s.text+' '+s.theory?.title).includes(compact(pair.hi)));expect(en,kind+': '+pair.en.slice(0,30)).toBeGreaterThanOrEqual(0);expect(hi).toBe(en);}
  for(const s of slides){const r=kind==='as-is'?asIsLayout(p,s):theoryLayout(p,s),texts=r.elements.filter(e=>e.kind==='text'&&!e.id.startsWith('theory-bullet'));expect(r.warnings).toEqual([]);expect(Math.min(...texts.filter(e=>e.x<960).map(e=>e.y))).toBe(contentGeometry(p,s).y);expect(Math.min(...texts.filter(e=>e.x>=960).map(e=>e.y))).toBe(contentGeometry(p,s).y);}
 }
});

function oldOffsetDeck(kind:string){
 const p=newProject();p.theme.mode='custom';p.style={...p.style,size:20,contentPlacement:'side-by-side',questionLanguageOrder:'en-first'};
 p.source=shiftedDeliverySource;
 const items=shiftedDeliverySource.split('\n\n'),parts=[items.slice(0,3),items.slice(3)],id='old-delivery';let offset=0;
 p.slides=parts.map((values,part)=>{
  const text=values.join('\n\n')+(part===0?'\n\n':''),start=offset;offset+=text.length;
  return {...blankSlide(),id:id+'-'+part,text,layout:kind==='theory'?'theory' as const:'steps' as const,preserveSource:kind==='as-is',pairedColumns:true,
   ...(kind==='theory'?{text:values.join('\n\n'),theory:{title:''},theoryFlow:{id,part,count:2,title:'',items,itemIndexes:part?[3,4]:[0,1,2],renderedTitle:'',renderedItems:values,signature:'old-layout'}}:{asIsFlow:{id,text:p.source,start,end:offset,rendered:text,signature:'old-layout'}})};
 });
 p.assets.diagram={id:'diagram',name:'Days and things',width:240,height:260,data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgQIAKkZzlgAAAABJRU5ErkJggg=='};
 p.slides[0].images=[{id:'delivery-image',assetId:'diagram',wrapText:true,contentAnchor:deliveryPairs[0].en,placement:{x:840,y:410,w:240,h:260,fit:'contain'}}];
 return p;
}
function verifyDeck(p:Project){
 for(const pair of deliveryPairs){const en=p.slides.findIndex(s=>compact(s.text).includes(compact(pair.en))),hi=p.slides.findIndex(s=>compact(s.text).includes(compact(pair.hi)));expect(en).toBeGreaterThanOrEqual(0);expect(hi).toBe(en);}
 for(const s of p.slides){const r=resolveSlide(p,s,templates,0),g=contentGeometry(p,s),text=r.elements.filter(e=>e.editId==='body'||e.id.startsWith('theory-item-'));
  expect(r.warnings).toEqual([]);for(const left of [true,false])expect(Math.min(...text.filter(e=>(e.x<960)===left).map(e=>e.y))).toBe(g.y);
  for(const image of s.images||[])for(const e of text){const b=image.placement;expect(e.x<b.x+b.w&&e.x+e.w>b.x&&e.y<b.y+b.h&&e.y+e.h>b.y).toBe(false);}
 }
 expect(p.slides.flatMap(s=>s.images||[])).toHaveLength(1);
}
it.each(['as-is','theory'])('repairs existing offset %s pages, including their picture and font refill',kind=>{
 const reflow=kind==='as-is'?autoFlowAsIs:autoFlowTheory;let p=reflow(oldOffsetDeck(kind));verifyDeck(p);const large=p.slides.length,firstSize=p.slides[0].text.length;
 for(const order of ['hi-first','en-first'] as const){p=reflow(styleWithPassageFlow(p,p.slides[0].id,true,{size:15,questionLanguageOrder:order}));verifyDeck(p);}
 expect(p.slides.length).toBeLessThanOrEqual(large);expect(p.slides[0].text.length).toBeGreaterThan(firstSize);expect(reflow(p)).toBe(p);
});
it('exports repaired matching pairs and picture positions using the same layout as preview',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{const p=autoFlowTheory(oldOffsetDeck('theory')),zip=await JSZip.loadAsync(await(await exportDeck(p,templates,{format:'editable',range:'all',answers:false,notes:false,clickAnswers:true},()=>{})).arrayBuffer());const contents:string[]=[];
  for(const [i,s] of p.slides.entries()){
   const xml=await zip.file('ppt/slides/slide'+(i+1)+'.xml')!.async('string'),doc=new JSDOM(xml,{contentType:'text/xml'}).window.document;
   const fragments=readContentFragments(doc);contents.push(compact([fragments.filter(f=>f.x<960).map(f=>f.text).join(' '),fragments.filter(f=>f.x>=960).map(f=>f.text).join(' ')].join(' ')));
   for(const e of resolveSlide(p,s,templates,i).elements.filter(e=>e.id.startsWith('theory-item-')||e.id==='delivery-image')){
    if(e.kind==='text'){expectContentElement(doc,e);continue;}const name=e.kind==='image'?'ClassSlide Content Image '+e.id:'ClassSlide Text '+e.id,node=[...doc.getElementsByTagNameNS('*','cNvPr')].find(n=>n.getAttribute('name')===name)!;expect(node).toBeTruthy();const off=node.parentElement!.parentElement!.getElementsByTagNameNS('*','off')[0];expect(Number(off.getAttribute('x'))/6350).toBeCloseTo(e.x,1);expect(Number(off.getAttribute('y'))/6350).toBeCloseTo(e.y,1);
   }
  }
  for(const pair of deliveryPairs){const en=contents.findIndex(c=>c.includes(compact(pair.en))),hi=contents.findIndex(c=>c.includes(compact(pair.hi)));expect(en).toBeGreaterThanOrEqual(0);expect(hi).toBe(en);}
 }finally{vi.unstubAllGlobals();}
});

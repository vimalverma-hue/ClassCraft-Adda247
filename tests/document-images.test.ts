import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import JSZip from 'jszip';
import {createCanvas} from '@napi-rs/canvas';
import {jsPDF} from 'jspdf';
import {officePictures} from '../src/documentImages';
import {extractPdfImages,pdfImageRegions} from '../src/pdfImages';
import {importDocumentContent,addDocumentImages} from '../src/documentImageSlides';
import {newProject,blankSlide,type TemplateSet} from '../src/model';
import {resolveSlide} from '../src/layout';
import {exportDeck} from '../src/exporter';
import {createPassageGroup,autoFlowPassages} from '../src/passageFlow';
import {createAsIsSlides,autoFlowAsIs} from '../src/asIsContent';
const signal=()=>new AbortController().signal;
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const canvas=createCanvas(320,180);canvas.getContext('2d').fillStyle='#397f65';canvas.getContext('2d').fillRect(0,0,320,180);
const data=canvas.toDataURL('image/png'),asset={id:'doc-image',name:'Diagram',width:320,height:180,data};
it('extracts Word embedded images with nearby text, skipping unreferenced and external pictures',async()=>{
 const z=new JSZip();z.file('word/document.xml','<w:document xmlns:w="w" xmlns:a="a" xmlns:r="r"><w:body><w:p><w:r><w:t>Plant diagram question</w:t><a:blip r:embed="rId1"/></w:r></w:p><w:p><a:blip r:link="external"/></w:p></w:body></w:document>');
 z.file('word/_rels/document.xml.rels','<Relationships><Relationship Id="rId1" Target="media/diagram.png"/><Relationship Id="external" Target="https://example.com/secret.png" TargetMode="External"/></Relationships>');
 z.file('word/media/diagram.png',canvas.toBuffer('image/png'));z.file('word/media/unused.png',canvas.toBuffer('image/png'));
 const result=await officePictures(await z.generateAsync({type:'uint8array'}),'docx',signal());expect(result.pictures).toHaveLength(1);expect(result.pictures[0].anchor).toContain('Plant diagram');expect(result.pictures[0].bytes).toEqual(new Uint8Array(canvas.toBuffer('image/png')));
});
it('extracts real image-only PowerPoint pictures in slide order',async()=>{
 const result=await officePictures(new Uint8Array(fs.readFileSync('tests/fixtures/scanned.pptx')),'pptx',signal());expect(result.pictures).toHaveLength(2);expect(result.pictures.map(p=>p.page)).toEqual([1,2]);
});
it('extracts actual PDF images without losing page text and supports cancellation',async()=>{
 const doc=new jsPDF();doc.text('Plant structure',20,20);doc.addImage(data,'PNG',20,40,100,60);doc.addPage();doc.text('Second page',20,20);doc.addImage(data,'PNG',40,70,60,40);
 const bytes=new Uint8Array(doc.output('arraybuffer')),assets={workerSrc:pathToFileURL(path.resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')).href,base:path.resolve('node_modules/pdfjs-dist').replaceAll('\\','/')+'/'};
 const result=await extractPdfImages(bytes,'lesson.pdf',signal(),()=>{},assets,()=>createCanvas(1,1) as unknown as HTMLCanvasElement);
 expect(result.images).toHaveLength(2);expect(result.images.map(i=>i.page)).toEqual([1,2]);expect(result.images[0].anchor).toContain('Plant structure');expect(result.images[0].asset.width/result.images[0].asset.height).toBeCloseTo(100/60,1);
 const controller=new AbortController();controller.abort();await expect(extractPdfImages(bytes,'lesson.pdf',controller.signal,()=>{},assets)).rejects.toMatchObject({name:'AbortError'});
});
it('transforms, bounds and deduplicates PDF image regions',()=>{
 const ops={save:1,restore:2,transform:3,paintImageXObject:4};
 const r=pdfImageRegions({fnArray:[1,3,4,4,2,1,3,4,2],argsArray:[[],[100,0,0,50,20,30],[],[],[],[],[0,40,-80,0,180,20],[],[]]},ops,[1,0,0,1,0,0],200,200);
 expect(r).toEqual([{x:20,y:30,w:100,h:50},{x:100,y:20,w:80,h:40}]);
});
it('appends or replaces pending pictures, places near matching text, retains editable objects without duplication',()=>{
 const p=newProject();p.theme.mode='custom';p.slides=[{...blankSlide(),layout:'mcq',text:'Q1. Plant structure?\nA. Stem\nB. Root'}];
 let imported=importDocumentContent(p,'Plant structure?',false,[{asset,anchor:'Plant structure',sourceName:'notes.docx'}]);imported=addDocumentImages(imported,templates);
 expect(imported.slides[0].images).toHaveLength(1);const r=resolveSlide(imported,imported.slides[0],templates,0),image=r.elements.find(e=>e.kind==='image')!;
 expect(image.imageSize).toEqual([320,180]);for(const text of r.elements.filter(e=>e.id.startsWith('option-')||e.id==='question'))expect(text.x+text.w).toBeLessThan(image.x);
 expect(addDocumentImages(imported,templates).slides[0].images).toHaveLength(1);
 expect(importDocumentContent(imported,'More',true,[]).documentImages).toHaveLength(1);
 expect(importDocumentContent(imported,'New',false,[]).documentImages).toEqual([]);
});
it('keeps image-only uploads available as small editable images',()=>{
 const p=newProject();p.slides=[];const imported=addDocumentImages(importDocumentContent(p,'',false,[{asset,anchor:'',sourceName:'scan.pdf'}]),templates);
 expect(imported.slides).toHaveLength(1);expect(imported.slides[0].images?.[0].placement.fit).toBe('contain');expect(imported.slides[0].timer).toBeNull();expect(imported.slides[0].images![0].placement.w).toBeLessThanOrEqual(400);
});
it('embeds imported picture bytes and placement in editable PowerPoint',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{const p=newProject();p.theme.mode='custom';p.slides=[];const imported=addDocumentImages(importDocumentContent(p,'',false,[{asset,anchor:'',sourceName:'scan.pdf'}]),templates);
 const zip=await JSZip.loadAsync(await(await exportDeck(imported,templates,{format:'editable',range:'all',answers:false,notes:false},()=>{})).arrayBuffer());
 const slide=await zip.file('ppt/slides/slide1.xml')!.async('string');expect(slide).toContain('ClassSlide Content Image image-import-');expect(Object.keys(zip.files).some(p=>/^ppt\/media\/image/.test(p))).toBe(true);
 }finally{vi.unstubAllGlobals();}
});

it('wraps text around a moved imported picture while keeping the image with its source slide',()=>{
 const p=newProject();p.theme.mode='custom';p.slides=[{...blankSlide(),layout:'mcq',text:'Q1. पौधे का भाग?\nWhich part of a plant?\nA. जड़ / Root\nB. तना / Stem\nC. पत्ती / Leaf\nD. फूल / Flower'}];
 const out=addDocumentImages(importDocumentContent(p,'Plant',false,[{asset,anchor:'पौधे का भाग',sourceName:'notes.docx'}]),templates);out.style.contentPlacement='side-by-side';out.slides[0].images![0].placement={x:80,y:200,w:350,h:220,fit:'contain'};
 const r=resolveSlide(out,out.slides[0],templates,0),picture=r.elements.find(e=>e.kind==='image')!;
 for(const text of r.elements.filter(e=>e.id.startsWith('option-')||e.id.startsWith('question')))expect(text.x>=picture.x+picture.w||text.x+text.w<=picture.x||text.y>=picture.y+picture.h||text.y+text.h<=picture.y).toBe(true);
 expect(out.slides).toHaveLength(1);expect(r.warnings).toEqual([]);
});

it('keeps many related imported pictures compact on their content slide, without image-only continuation slides',()=>{
 const p=newProject();p.slides=[{...blankSlide(),layout:'mcq',text:'Q1. Plant structure?\nA. Stem\nB. Root'}];
 const out=addDocumentImages(importDocumentContent(p,'Plant structure?',false,Array.from({length:15},(_,i)=>({asset:{...asset,id:'plant-'+i},anchor:'Plant structure',sourceName:'notes.docx'}))),templates);
 expect(out.slides).toHaveLength(1);expect(out.slides[0].images).toHaveLength(15);expect(resolveSlide(out,out.slides[0],templates,0).warnings).toEqual([]);
 for(const image of out.slides[0].images!){const b=image.placement;expect(b.h).toBeGreaterThan(0);expect(b.y+b.h).toBeLessThanOrEqual(990);expect(b.w).toBeLessThanOrEqual(asset.width);}
});

it('reflows a passage and an as-is continuation when an imported image is moved on a later page',()=>{
 const p=newProject();p.style.size=28;p.assets[asset.id]=asset;
 const source='Students observe the plant and study how roots absorb water from the soil. '.repeat(60),q={...blankSlide(),layout:'mcq' as const,text:'Q1. Plant structure?\nA. Stem\nB. Root'};
 for(const kind of ['passage','as-is']){
  let next=kind==='passage'?{...p,slides:createPassageGroup(p,q,{id:'plants',text:source},'before',templates)}:createAsIsSlides({...p,source});
  const page=next.slides[1];expect(page).toBeTruthy();page.images=[{id:'image-plant',assetId:asset.id,wrapText:true,placement:{x:80,y:180,w:700,h:520,fit:'contain'}}];
  next=kind==='passage'?autoFlowPassages(next,templates):autoFlowAsIs(next);
  expect(next.slides.some(s=>s.images?.some(i=>i.id==='image-plant'))).toBe(true);
  for(const [index,s] of next.slides.entries()){const r=resolveSlide(next,s,templates,index);expect(r.warnings).toEqual([]);for(const image of s.images||[])for(const e of r.elements.filter(e=>e.id==='body')){const b=image.placement;expect(e.x>=b.x+b.w||e.x+e.w<=b.x||e.y>=b.y+b.h||e.y+e.h<=b.y).toBe(true);}}
  expect(next.slides.map(s=>s.text).join(' ').match(/observe/g)).toHaveLength(60);
 }
});

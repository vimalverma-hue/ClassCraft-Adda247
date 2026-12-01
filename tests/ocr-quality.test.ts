import {beforeAll,afterAll,it,expect,vi} from 'vitest';
import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {createWorker,type Worker} from 'tesseract.js';
import {jsPDF} from 'jspdf';
import JSZip from 'jszip';
import {ocrScale,prepareOcrCanvas,preferOcrResult,recognizeOcrCanvas,ocrResult} from '../src/ocrQuality';
import {pdfOcr} from '../src/ocrContent';
import {pptxText,officeZip} from '../src/contentFiles';
let real:Worker,reader:Worker;
const canvasFactory=()=>createCanvas(1,1) as unknown as HTMLCanvasElement;
beforeAll(async()=>{real=await createWorker('eng+hin',1,{langPath:path.resolve('public/readers/ocr/lang'),cacheMethod:'none'});reader={setParameters:real.setParameters,recognize:(canvas:any,options:any,output:any)=>real.recognize(canvas.toBuffer('image/png'),options,output)} as Worker;},30000);
afterAll(async()=>{await real?.terminate();});
it('keeps high resolution and normalizes dark scans without deleting antialiased vowel marks',()=>{
 expect(ocrScale(4000,3000)).toBeCloseTo(1.05);expect(ocrScale(1000,600)).toBe(2);
 const input=createCanvas(200,100),ctx=input.getContext('2d');ctx.fillStyle='#111';ctx.fillRect(0,0,200,100);ctx.fillStyle='#ccc';ctx.fillRect(50,20,2,30);
 const output=prepareOcrCanvas(input as unknown as HTMLCanvasElement,canvasFactory),pixels=output.getContext('2d')!;
 expect(pixels.getImageData(20,20,1,1).data[0]).toBe(238);expect(pixels.getImageData(70,40,1,1).data[0]).toBe(51);expect(pixels.getImageData(0,0,1,1).data[0]).toBe(255);
});
it('does real bilingual OCR on a dark scanned slide and keeps its question, options and answer',async()=>{
 const image=await loadImage(fs.readFileSync('tests/fixtures/ocr-1.png')),input=createCanvas(image.width,image.height),ctx=input.getContext('2d');ctx.drawImage(image,0,0);const pixels=ctx.getImageData(0,0,input.width,input.height);for(let i=0;i<pixels.data.length;i+=4)for(let c=0;c<3;c++)pixels.data[i+c]=255-pixels.data[i+c];ctx.putImageData(pixels,0,0);
 const result=await recognizeOcrCanvas(reader,input as unknown as HTMLCanvasElement,()=>{},()=>{},canvasFactory);
 expect(result.text).toContain('भारत');expect(result.text).toContain('राजधानी');expect(result.text).toContain('Q.1');expect(result.text).toContain('New Delhi');expect(result.text).toMatch(/Answer|उत्तर/i);fs.writeFileSync('test-output/ocr-quality-dark.txt',result.text);
},30000);
it('does not replace a full reading with a confident title or discard uncertain words and emoji',()=>{
 const full={text:'Q.1 Capital? A. Delhi B. Mumbai C. Patna D. Jaipur Answer: A',confidence:59};expect(preferOcrResult(full,{text:'Capital',confidence:99})).toBe(full);
 expect(ocrResult({text:'📋 INDEX\nA. दिल्ली\n1950\n| |\nx + y = 2',confidence:60,blocks:[{paragraphs:[{lines:[{text:'| |',confidence:8}]}]}] as any}).text).toBe('📋 INDEX\nA. दिल्ली\n1950\nx + y = 2');
});
it('finds scanned PDF body under a selectable header and retains the native text',async()=>{
 const pdf=new jsPDF();pdf.text('Teaching notes: a selectable heading longer than forty characters',10,15);pdf.addImage(new Uint8Array(fs.readFileSync('tests/fixtures/ocr-1.png')),'PNG',10,30,190,220);
 const recognize=vi.fn(async()=>({text:'Scanned question and options',confidence:92}));const assets={workerSrc:pathToFileURL(path.resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')).href,base:path.resolve('node_modules/pdfjs-dist').replaceAll('\\','/')+'/'};
 const result=await pdfOcr(new Uint8Array(pdf.output('arraybuffer')),{mode:'auto',language:'hin+eng'},new AbortController().signal,()=>{},recognize,assets,canvasFactory);
 expect(recognize).toHaveBeenCalledOnce();expect(result.text).toContain('selectable heading');expect(result.text).toContain('Scanned question');
});
it('OCRs distinct visible crops of one PPT asset, respects transforms and skips hidden pictures',async()=>{
 const zip=await officeZip(new Uint8Array(fs.readFileSync('tests/fixtures/scanned.pptx')));const target='ppt/slides/slide1.xml';let xml=await zip.file(target)!.async('string');const pic=xml.match(/<p:pic>.*?<\/p:pic>/s)![0];
 const cropped=pic.replace('<a:stretch>','<a:srcRect l="50000"/><a:stretch>').replace('<a:xfrm>','<a:xfrm rot="5400000" flipH="1">');const hidden=pic.replace(/<p:cNvPr /,'<p:cNvPr hidden="1" ');zip.file(target,xml.replace(pic,pic+cropped+hidden));
 const seen:any[]=[];await pptxText(zip,async(_bytes,_name,picture)=>{seen.push(picture);return 'Text '+seen.length;});
 expect(seen).toHaveLength(3);expect(seen[1]).toMatchObject({crop:{left:.5},rotation:90,flipH:true});
});

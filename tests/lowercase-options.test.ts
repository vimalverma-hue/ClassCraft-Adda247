import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {jsPDF} from 'jspdf';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {extractPdf} from '../src/pdfContent';
import {extractMCQs} from '../src/mcq';
import {createMCQDeck} from '../src/mcqSlides';
import {createAsIsSlides} from '../src/asIsContent';
import {resolveSlide} from '../src/layout';
import {newProject,type TemplateSet} from '../src/model';
import {exportDeck} from '../src/exporter';
const question='Which of the following words can fit in the blank A?';
const words=['acumen','innovations','rescind','advance','Both A and B'];
const source=question+'\n'+words.map((word,i)=>String.fromCharCode(97+i)+'. '+word).join('\n');
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
it('keeps all five lowercase dotted choices as separate editable options with automatic Q numbering',()=>{
 const p=createMCQDeck({...newProject(),source:source+'\nAnswer: e\n\n'+source},templates).project;
 expect(p.slides).toHaveLength(2);expect(p.slides.map(s=>s.text.split('\n')[0])).toEqual(['Q.1 '+question,'Q.2 '+question]);
 const r=resolveSlide(p,p.slides[0],templates,0),options=r.elements.filter(e=>e.id.startsWith('option-'));
 expect(options.map(e=>e.text)).toEqual(words.map((word,i)=>String.fromCharCode(97+i)+'. '+word));expect(options.every(e=>e.editable)).toBe(true);expect(p.slides[0].correctOption).toBe(4);expect(r.warnings).toEqual([]);
});
it('repairs the screenshot suffix sequence without changing ordinary text or As is content',()=>{
 const raw=question+'\n'+words.map((word,i)=>word+String.fromCharCode(97+i)+'.').join('\n');
 expect(extractMCQs(raw).questions[0].options.map(o=>o.text)).toEqual(words);
 const prose='Some data.\nA local club.\nMusic.';expect(extractMCQs(prose).questions).toEqual([]);
 expect(createAsIsSlides({...newProject(),source:raw}).slides.map(s=>s.text).join('')).toBe(raw);
});
it('preserves supplied question numbers and continues unnumbered questions without double Q prefixes',()=>{
 const p=createMCQDeck({...newProject(),source:'6. Questions\n'+source+'\n\n'+source+'\n\nQ.10 '+source},templates).project;
 expect(p.slides.map(s=>s.text.split('\n')[0])).toEqual(['Q.6 '+question,'Q.7 '+question,'Q.10 '+question]);
});
it('reads actual PDF options whose lowercase labels are painted after the text',async()=>{
 const pdf=new jsPDF();pdf.setFontSize(12);pdf.text(question,15,20);
 words.forEach((word,i)=>pdf.text(word,23,35+i*10));
 words.forEach((_,i)=>pdf.text(String.fromCharCode(97+i)+'.',17,35+i*10));
 const assets={workerSrc:pathToFileURL(path.resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')).href,base:path.resolve('node_modules/pdfjs-dist').replaceAll('\\','/')+'/'};
 const read=await extractPdf(new Uint8Array(pdf.output('arraybuffer')),()=>{},assets),mcqs=extractMCQs(read.text);
 expect(mcqs.questions).toHaveLength(1);expect(mcqs.questions[0].options.map(o=>o.text)).toEqual(words);
});
it('exports lowercase labels and edited question/option text as editable PowerPoint shapes',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{
  const t=structuredClone(templates);for(const variant of ['dark','light'] as const)for(const s of t[variant].slides)for(const item of s.items)if(item.src)item.src='data:image/jpeg;base64,'+fs.readFileSync('public'+item.src).toString('base64');
  const p=createMCQDeck({...newProject(),source},t).project;p.slides[0].edits={'question':'Q.1 संशोधित प्रश्न / Edited question?','option-0':'a. नया / New'};
  const blob=await exportDeck(p,t,{format:'editable',range:'all',answers:false,notes:false},()=>{}),bytes=await blob.arrayBuffer(),zip=await JSZip.loadAsync(bytes),xml=await zip.file('ppt/slides/slide1.xml')!.async('string'),doc=new JSDOM(xml,{contentType:'text/xml'}).window.document;
  expect([...doc.getElementsByTagNameNS('*','cNvPr')].filter(n=>n.getAttribute('name')==='ClassSlide Content')).toHaveLength(1);
  const text=[...doc.getElementsByTagNameNS('*','t')].map(n=>n.textContent).join('');expect(text).toContain('Q.1 संशोधित प्रश्न / Edited question?');expect(text).toContain('a. नया / New');for(let i=1;i<words.length;i++)expect(text).toContain(String.fromCharCode(97+i)+'. '+words[i]);
  fs.mkdirSync('test-output',{recursive:true});fs.writeFileSync('test-output/lowercase-options.pptx',Buffer.from(bytes));
 }finally{vi.unstubAllGlobals();}
});

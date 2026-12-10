import {it,expect,vi} from 'vitest';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import fs from 'node:fs';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {blankSlide,newProject,type TemplateSet} from '../src/model';
import {resolveSlide} from '../src/layout';
import {normalizeProse} from '../src/proseText';
import {paragraphRunLines} from '../src/paragraphLayout';
import {measure} from '../src/parser';
import {SlideCanvas} from '../src/SlideCanvas';
import {exportDeck} from '../src/exporter';
import {keywordBackgrounds} from '../src/keywordBackgrounds';
const source=fs.readFileSync('tests/fixtures/paragraph-width.txt','utf8');
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
function sample(){const p=newProject();p.style={...p.style,font:'Kokila',size:22,lineHeight:1.15};p.slides=[{...blankSlide(),layout:'mcq',mcqOnly:true,text:source+'\nA) First combination\nB) Second combination\nC) Third combination\nD) Fourth combination'}];return p;}
it('unwraps the supplied paragraph across the full box but retains numbered headings and columns',()=>{
 const text=normalizeProse(source),lines=text.trimEnd().split('\n');expect(lines).toHaveLength(3);expect(lines[0]).toBe('1. Questions');expect(lines[2]).toBe('COLUMN 1');expect(lines[1]).toContain('In the first column');expect(text.replace(/\s+/g,' ').trim()).toBe(source.replace(/\s+/g,' ').trim());
 const p=sample(),r=resolveSlide(p,p.slides[0],templates,0),q=r.elements.find(e=>e.id==='question')!;expect(q.align).toBe('justify');expect(q.w).toBe(1760);expect(r.warnings).toEqual([]);expect(q.justifiedLines?.filter(Boolean).length).toBeGreaterThan(1);
 const rows=paragraphRunLines(q);rows.forEach(({runs,spacing},i)=>{const width=runs.reduce((sum,run)=>sum+measure(run.text,q.size!,run.font||q.font!,run.bold??q.bold)+(run.text.match(/ /g)||[]).length*spacing,0);if(q.justifiedLines?.[i])expect(width).toBeCloseTo(q.w,6);else expect(spacing).toBe(0);});
 for(const option of r.elements.filter(e=>e.id.startsWith('option-')))expect(option.justifiedLines).toBeUndefined();
 const html=renderToStaticMarkup(<SlideCanvas slide={r}/>);expect(html).toContain('data-paragraph-line=');expect(html).toContain('word-spacing:');
});
it('does not join language boundaries, input/steps, headings or labelled statements',()=>{
 const text='Input: 3 6 9\nStep I: 9 6 3\n\nयह हिंदी में एक पूरा वाक्य है जो अपनी भाषा में रहेगा।\nThis English paragraph is separate from the Hindi paragraph above it.\nCOLUMN 2\nD. The first statement\nE. The second statement';expect(normalizeProse(text)).toBe(text);
});
it('justifies theory paragraphs and positions their keyword backgrounds after the expanded spaces',()=>{
 const p=sample();p.slides=[{...blankSlide(),layout:'theory',theory:{title:'Paragraph'},text:source.split('\n').slice(1,-2).join('\n'),style:{highlight:'first column'}}];const r=resolveSlide(p,p.slides[0],templates,0),e=r.elements.find(e=>e.id==='theory-item-0')!;expect(e.align).toBe('justify');expect(keywordBackgrounds(e).length).toBeGreaterThan(0);for(const box of keywordBackgrounds(e)){expect(box.x).toBeGreaterThanOrEqual(e.x-5);expect(box.x+box.w).toBeLessThanOrEqual(e.x+e.w+10);}expect(r.warnings).toEqual([]);
});
it('exports editable justified paragraphs with measured word spacing and leaves headings/options alone',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{const p=sample(),t=structuredClone(templates);for(const variant of ['dark','light'] as const)for(const s of t[variant].slides)for(const item of s.items)if(item.src)item.src='data:image/jpeg;base64,'+fs.readFileSync('public'+item.src).toString('base64');
  const blob=await exportDeck(p,t,{format:'editable',range:'all',answers:false,notes:false},()=>{}),bytes=await blob.arrayBuffer(),zip=await JSZip.loadAsync(bytes),doc=new JSDOM(await zip.file('ppt/slides/slide1.xml')!.async('string'),{contentType:'text/xml'}).window.document;
  const tag=[...doc.getElementsByTagNameNS('*','cNvPr')].find(n=>n.getAttribute('name')==='ClassSlide Content')!,shape=tag.parentElement!.parentElement!;expect([...shape.getElementsByTagNameNS('*','rPr')].some(n=>Number(n.getAttribute('spc'))>0)).toBe(true);expect([...shape.getElementsByTagNameNS('*','pPr')].every(n=>n.getAttribute('algn')==='l')).toBe(true);
  const paras=[...shape.getElementsByTagNameNS('*','p')];expect(paras.map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join(''))[0]).toContain('1. In the following questions');expect(paras.some(p=>p.textContent?.includes('COLUMN 1'))).toBe(true);
  fs.mkdirSync('test-output',{recursive:true});fs.writeFileSync('test-output/paragraph-justified.pptx',Buffer.from(bytes));
 }finally{vi.unstubAllGlobals();}
});

import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {newProject,blankSlide,type TemplateSet} from '../src/model';
import {resolveSlide} from '../src/layout';
import {answerOverlay} from '../src/answers';
import {exportDeck} from '../src/exporter';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
function sample(count=5){const p=newProject();p.theme.mode='custom';p.slides=[{...blankSlide(),layout:'mcq',mcqOnly:true,optionsMode:'adaptive',text:'Q17. Find the odd one out.\n'+Array.from({length:count},(_,i)=>String.fromCharCode(65+i)+'. '+['O','M','P','R','N','T','V','W'][i]).join('\n\n'),correctOption:count-1,answerReveal:true}];return p;}
it.each([2,3,4,5,6,7,8])('lays out %s short options in two columns including an odd last row',count=>{
 const p=sample(count),r=resolveSlide(p,p.slides[0],templates,0),opts=r.elements.filter(e=>e.id.startsWith('option-'));
 expect(opts).toHaveLength(count);expect(r.warnings).toEqual([]);
 opts.forEach((e,i)=>{expect(e.x).toBe(opts[i%2].x);if(i%2===1){expect(e.y).toBe(opts[i-1].y);expect(e.x).toBeGreaterThan(opts[i-1].x);}if(i>=2)expect(e.y).toBeGreaterThan(opts[i-2].y);});
 expect(answerOverlay(p.slides[0],r)?.text).toBe(opts.at(-1)!.text);
});
it('adapts per slide, honours explicit vertical, and supports forced columns with wrapped options',()=>{
 const p=sample(),short=p.slides[0],long={...short,id:'long',text:short.text.replace('A. O','A. '+('A long statement that wraps across lines. ').repeat(6))};p.slides=[short,long];
 const xs=(s:typeof short)=>resolveSlide(p,s,templates,0).elements.filter(e=>e.id.startsWith('option-')).map(e=>e.x);
 expect(new Set(xs(short)).size).toBe(2);expect(new Set(xs(long)).size).toBe(1);expect(new Set(xs({...short,optionsMode:'vertical'})).size).toBe(1);expect(new Set(xs({...long,optionsMode:'columns'})).size).toBe(2);
});
it('exports five options and the last answer in the same two-column positions',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{const p=sample(),r=resolveSlide(p,p.slides[0],templates,0),zip=await JSZip.loadAsync(await(await exportDeck(p,templates,{format:'editable',range:'all',answers:false,notes:false,clickAnswers:true},()=>{})).arrayBuffer());
  const doc=new JSDOM(await zip.file('ppt/slides/slide1.xml')!.async('string'),{contentType:'text/xml'}).window.document;
  for(const e of r.elements.filter(e=>e.id.startsWith('option-'))){const tag=[...doc.getElementsByTagNameNS('*','cNvPr')].find(n=>n.getAttribute('name')==='ClassSlide Text '+e.id)!,shape=tag.parentElement!.parentElement!,off=shape.getElementsByTagNameNS('*','off')[0];expect(Number(off.getAttribute('x'))).toBeCloseTo(e.x*6350,0);expect(Number(off.getAttribute('y'))).toBeCloseTo(e.y*6350,0);}
 }finally{vi.unstubAllGlobals();}
});

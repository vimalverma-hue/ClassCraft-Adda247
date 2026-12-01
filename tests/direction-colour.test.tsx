import {it,expect,vi} from 'vitest';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import fs from 'node:fs';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {newProject,blankSlide,type TemplateSet} from '../src/model';
import {createMCQDeck} from '../src/mcqSlides';
import {resolveSlide} from '../src/layout';
import {highlightedRuns} from '../src/textHighlight';
import {readableColour} from '../src/colourContrast';
import {SlideCanvas} from '../src/SlideCanvas';
import {exportDeck} from '../src/exporter';
import {translateWithReferences} from '../src/translationReferences';
import {normalizeProse} from '../src/proseText';
import {translationRows} from '../src/translationRows';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const heading='Directions (9-13): Read the following information carefully and answer all the questions given below:';
const hindiHeading='दिशा-निर्देश (9-13): निम्नलिखित जानकारी ध्यानपूर्वक पढ़ें और नीचे दिए गए प्रश्नों के उत्तर दें:';
function sample(mode:'before'|'repeat',variant:'dark'|'light'='dark'){
 const p=newProject();p.theme={...p.theme,mode:'custom',variant,background:variant==='dark'?'#191b1c':'#ffffff',textColor:variant==='dark'?'#ffffff':'#171925'};
 p.source=heading+'\nAll tables are trains.\nQ9. Which follows?\nA) First\nB) Second\nAnswer: B';p.mcqPassageMode=mode;p.style={...p.style,headingColor:'#00e6cc',font:'Noto Sans',size:32};
 return createMCQDeck(p,templates,undefined,true).project;
}
it.each(['before','repeat'] as const)('colours the full wrapped Directions line in %s mode without colouring passage or options',mode=>{
 const p=sample(mode),s=p.slides.find(s=>s.passageFlow?.role==='passage'||s.mcqContext)!;
 const r=resolveSlide(p,s,templates,0),e=r.elements.find(e=>e.id==='body'||e.id==='passage')!,runs=highlightedRuns(e);
 expect(e.directionLines!.length).toBeGreaterThan(1);expect(runs.filter(r=>r.color==='#00e6cc').map(r=>r.text).join('').replace(/\s+/g,' ').trim()).toBe(heading);
 expect(runs.find(r=>r.text.includes('All tables'))?.color).toBeUndefined();expect(e.editable).toBe(true);
 expect(renderToStaticMarkup(<SlideCanvas slide={r}/>)).toContain('color:#00e6cc');
 s.style.headingColor='';expect(resolveSlide(p,s,templates,0).elements.find(item=>item.id===e.id)?.directionColor).toBeUndefined();
});
it('recognises Hindi directions and retains complete editable text',()=>{
 const p=sample('repeat');const s=p.slides[0];s.mcqContext!.text='दिशा-निर्देश (९-१३): जानकारी पढ़ें और प्रश्नों के उत्तर दें:\nसभी मेज रेल हैं।';
 const e=resolveSlide(p,s,templates,0).elements.find(e=>e.id==='passage')!;
 expect(highlightedRuns(e).filter(r=>r.color==='#00e6cc').map(r=>r.text).join('').replace(/\s+/g,' ')).toContain('प्रश्नों के उत्तर दें:');expect(highlightedRuns(e).find(r=>r.text.includes('सभी मेज'))?.color).toBeUndefined();
});
it('exports identical heading and body colours as editable PowerPoint runs in both themes',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{for(const variant of ['dark','light'] as const){
  const p=sample('repeat',variant),blob=await exportDeck(p,templates,{format:'editable',range:'all',answers:false,notes:false},()=>{}),zip=await JSZip.loadAsync(await blob.arrayBuffer());
  const doc=new JSDOM(await zip.file('ppt/slides/slide1.xml')!.async('string'),{contentType:'text/xml'}).window.document,runs=[...doc.getElementsByTagNameNS('*','r')];
  const read=(word:string)=>runs.find(r=>r.getElementsByTagNameNS('*','t')[0]?.textContent?.includes(word))!;
  const color=(word:string)=>read(word).getElementsByTagNameNS('*','srgbClr')[0].getAttribute('val')?.toLowerCase();
  expect(color('Directions')).toBe(readableColour('#00e6cc',p.theme.background).slice(1));expect(color('below')).toBe(color('Directions'));expect(color('All tables')).toBe(p.theme.textColor.slice(1));
 }}finally{vi.unstubAllGlobals();}
});
it.each(['en','hi'] as const)('preserves the full Directions line when translating from %s even if the engine flattens newlines',async from=>{
 const to=from==='en'?'hi':'en',sourceHead=from==='en'?heading:hindiHeading,targetHead=to==='hi'?hindiHeading:heading,sourceBody=from==='en'?'All tables are trains.':'सभी मेज रेल हैं।',targetBody=to==='hi'?'सभी मेज रेल हैं।':'All tables are trains.';
 const translate=vi.fn(async(text:string)=>text===sourceHead?targetHead:text===sourceBody?targetBody:'flattened translation');
 const result=await translateWithReferences(sourceHead+'\n'+sourceBody,from,to,translate);
 expect(result).toBe(targetHead+'\n'+targetBody);expect(translate.mock.calls.map(c=>c[0])).toEqual([sourceHead,sourceBody]);expect(normalizeProse(result)).toBe(result);
});
it('repairs an already merged Directions instruction without breaking at the range colon',()=>{
 for(const [head,body] of [[heading,'All tables are trains.'],[hindiHeading,'सभी मेज रेल हैं।']])expect(normalizeProse(head+' '+body)).toBe(head+'\n'+body);
 expect(translationRows(hindiHeading+'\nसभी मेज रेल हैं।',heading+' All tables are trains.')).toEqual([{hi:hindiHeading,en:heading},{hi:'सभी मेज रेल हैं।',en:'All tables are trains.'}]);
});
it('colours only the complete bilingual instructions in side-by-side preview and editable PPT',async()=>{
 const p=sample('before');p.style={...p.style,contentPlacement:'side-by-side',size:22};p.slides=[{...blankSlide(),layout:'steps',text:heading+' All tables are trains.\n\n'+hindiHeading+' सभी मेज रेल हैं।'}];
 const r=resolveSlide(p,p.slides[0],templates,0),texts=r.elements.filter(e=>e.kind==='text'&&e.editId==='body');
 expect(texts.filter(e=>e.directionLines?.length)).toHaveLength(2);const coloured=texts.flatMap(highlightedRuns).filter(r=>r.color==='#00e6cc').map(r=>r.text).join('');expect(coloured).toContain('Directions');expect(coloured).toContain('उत्तर दें:');expect(coloured).not.toContain('All tables');expect(coloured).not.toContain('सभी मेज');expect(r.warnings).toEqual([]);
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{const zip=await JSZip.loadAsync(await(await exportDeck(p,templates,{format:'editable',range:'all',answers:false,notes:false},()=>{})).arrayBuffer()),doc=new JSDOM(await zip.file('ppt/slides/slide1.xml')!.async('string'),{contentType:'text/xml'}).window.document,runs=[...doc.getElementsByTagNameNS('*','r')];
  const read=(word:string)=>runs.filter(r=>r.getElementsByTagNameNS('*','t')[0]?.textContent?.includes(word));
  for(const word of ['Directions','दिशा-निर्देश'])expect(read(word)[0].getElementsByTagNameNS('*','srgbClr')[0].getAttribute('val')?.toLowerCase()).toBe('00e6cc');
  for(const word of ['All tables','सभी मेज'])expect(read(word)[0].getElementsByTagNameNS('*','srgbClr')[0].getAttribute('val')?.toLowerCase()).toBe('ffffff');
 }finally{vi.unstubAllGlobals();}
});

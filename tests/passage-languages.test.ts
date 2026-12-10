import {expectContentElement} from './content-export-assertions';
import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {newProject,type TemplateSet} from '../src/model';
import {createMCQDeck} from '../src/mcqSlides';
import {languageEntries,translateEntries,applyLanguageEntries,prepareLanguageProject,missingDirections} from '../src/languages';
import {translateWithReferences} from '../src/translationReferences';
import {resolveSlide} from '../src/layout';
import {flowMCQContent,collapseMCQFlows} from '../src/mcqFlow';
import {styleWithPassageFlow} from '../src/passageFlow';
import {exportDeck} from '../src/exporter';
import {exportProject,importProject} from '../src/storage';
import {normalizeProse} from '../src/proseText';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const source=fs.readFileSync('tests/fixtures/twelve-persons.txt','utf8');
const signal=()=>new AbortController().signal;
const compact=(s:string)=>s.replace(/\s+/g,' ').trim();
const translate=vi.fn(async(text:string)=>'हिंदी अनुवाद: '+text);
it('removes pasted blank-line gaps between related statements while retaining bilingual boundaries',()=>{
 const text='All tables are trains.\n\n\nAll tigers are tables.\n \nAll triangles are tigers.\n\nNo train is a zip.';
 expect(normalizeProse(text)).toBe(text.replace(/\n\s*\n/g,'\n'));
 const directed=normalizeProse('Directions (1): Read the statements and answer the question below.\n\n'+text);
 expect(directed.split('\n')).toHaveLength(5);expect(normalizeProse(directed)).toBe(directed);
 expect(normalizeProse('सभी मेज रेल हैं।\n\nAll tables are trains.')).toBe('सभी मेज रेल हैं।\n\nAll tables are trains.');
 const p=newProject();p.source='Q1. Read the statements:\n'+text+'\nA) First\nB) Second';const made=createMCQDeck(p,templates,undefined,false).project;
 const question=resolveSlide(made,made.slides[0],templates,0).elements.find(e=>e.id==='question')!;
 expect(question.lines?.filter(line=>!line.trim())).toHaveLength(0);expect(question.text).toContain('No train is a zip.');
});
function deck(mode:'before'|'repeat'='repeat'){return createMCQDeck({...newProject(),source,contentMode:'mcq-paragraphs',mcqPassageMode:mode},templates,undefined,true).project;}
it.each(['before','repeat'] as const)('translates the whole shared passage once in %s mode, including directions and all MCQs',async mode=>{
 translate.mockClear();const p=prepareLanguageProject(deck(mode),templates,'slides'),entries=languageEntries(p),original=p.slides.find(s=>s.passageFlow)!.passageFlow!.context.text;
 const converted=await translateEntries(entries,'both',translate,signal(),()=>{}),next=applyLanguageEntries(p,converted,'both',templates);
 expect(translate.mock.calls.filter(([text])=>text.includes('Twelve persons'))).toHaveLength(1);
 const contexts=next.slides.flatMap(s=>s.passageFlow?[s.passageFlow.context]:[]);expect(contexts.length).toBeGreaterThan(0);
 for(const context of contexts){expect(context.text).toContain('हिंदी अनुवाद: Directions (1-3)');expect(context.text).toContain('Both Austin and Ella live in the same flat.');expect(context.text).toContain('Flat A');expect(context.text).toContain('Flat B');expect(context.text).toContain('Flat C');expect(context.text).not.toContain('ZXQREF');expect(context.languages?.en).toBe(original);}
 expect(collapseMCQFlows(next).slides.filter(s=>s.layout==='mcq')).toHaveLength(3);expect(next.slides.flatMap((s,i)=>resolveSlide(next,s,templates,i).warnings)).toEqual([]);
 const saved=await importProject(new File([await(await exportProject(next)).arrayBuffer()],'passage.zip'));expect(missingDirections(languageEntries(saved),'both')).toEqual([]);
 const english=applyLanguageEntries(saved,languageEntries(saved),'en',templates);for(const s of english.slides.filter(s=>s.passageFlow))expect(s.passageFlow!.context.text).toBe(original);
});
it('protects Latin identifiers and recovers their Hindi letter names',async()=>{
 const translator=vi.fn(async text=>text.replace('Flat','फ्लैट').replace('and','और'));
 expect(await translateWithReferences('Flat A and B, C, D.','en','hi',translator)).toBe('फ्लैट A और B, C, D.');
 expect(translator.mock.calls[0][0]).toContain('ZXQREF0QXZ');
 expect(await translateWithReferences('Flat A','en','hi',async()=> 'फ्लैट ए')).toBe('फ्लैट A');
});
it('preserves edited continuation text and answer identity through another reflow',()=>{
 const p=newProject();p.source='Q1. '+('This is the complete long question. ').repeat(70)+'\nA) First\nB) Second\nAnswer: B';
 let next=createMCQDeck(p,templates,undefined,false).project;expect(next.slides.length).toBeGreaterThan(1);
 const page=next.slides.find(s=>s.mcqFlow?.fields.body)!;page.edits.body=page.text.replace('complete','edited');
 const answer=next.slides.find(s=>s.layout==='mcq')!;answer.edits['option-0']='A) Updated first';answer.correctOption=0;
 next=flowMCQContent(next,templates);const collapsed=collapseMCQFlows(next);
 expect(collapsed.slides[0].text).toContain('edited long question');expect(collapsed.slides[0].text).toContain('A) Updated first');expect(collapsed.slides[0].correctOption).toBe(0);expect(collapsed.slides[0].edits).not.toHaveProperty('body');expect(collapsed.slides[0].edits).not.toHaveProperty('option-0');
 const names=next.slides.map(s=>s.name);expect(flowMCQContent(next,templates).slides.map(s=>s.name)).toEqual(names);
 next.slides[0].locked=true;expect(()=>prepareLanguageProject(next,templates,'slides')).toThrow('Unlock');
});
it('switches bilingual passages with Language order and keeps their translation cache',async()=>{
 const p=deck('before'),entries=await translateEntries(languageEntries(p),'both',translate,signal(),()=>{});
 const next=applyLanguageEntries(p,entries,'both',templates),englishFirst=flowMCQContent(styleWithPassageFlow(next,next.slides[0].id,false,{questionLanguageOrder:'en-first'}),templates);
 expect(englishFirst.slides.find(s=>s.passageFlow)!.passageFlow!.context.text).toMatch(/^Directions/);
 expect(missingDirections(languageEntries(englishFirst),'both')).toEqual([]);
});
it('keeps option labels in Latin characters, including originally Hindi labels',async()=>{
 const p=createMCQDeck({...newProject(),source:'Q1. क्या चुनें?\n(क) एक\n(ख) दो'},templates).project;
 const next=applyLanguageEntries(p,languageEntries(p),'hi',templates);expect(next.slides[0].text).toContain('A. एक\nB. दो');
});
it('separates Only MCQs from MCQ with paragraphs without losing supplied answers',()=>{
 const p={...newProject(),source:source+'\nAnswer key\n1-B, 2-C, 3-D'};
 const plain=createMCQDeck(p,templates,undefined,false).project,withPassage=createMCQDeck(p,templates,undefined,true).project;
 expect(plain.contentMode).toBe('mcq-only');expect(plain.slides).toHaveLength(3);expect(plain.slides.every(s=>!s.passageFlow&&!s.mcqContext)).toBe(true);
 expect(withPassage.contentMode).toBe('mcq-paragraphs');expect(withPassage.slides.some(s=>s.passageFlow)).toBe(true);expect(plain.slides.map(s=>s.correctOption)).toEqual([1,2,3]);
 expect(flowMCQContent(plain,templates).slides.every(s=>!s.passageFlow)).toBe(true);
});
it('continues oversized bilingual options at the chosen font and recombines them after reducing the size',()=>{
 const p=newProject();p.source='Q.1 Which statement follows?\n'+['A','B','C','D'].map((l,i)=>l+'. '+('यह पूरा कथन सुरक्षित रहना चाहिए। / The complete statement must remain visible. ').repeat(4+i)).join('\n')+'\nAnswer: D';
 let deck=createMCQDeck(p,templates,undefined,false).project;const logical=collapseMCQFlows(deck),original=logical.slides[0].text;
 deck=flowMCQContent(styleWithPassageFlow(deck,deck.slides[0].id,true,{size:34,optionSize:34}),templates);
 expect(deck.slides.length).toBeGreaterThan(1);for(const [i,s] of deck.slides.entries()){const r=resolveSlide(deck,s,templates,i);expect(r.warnings).toEqual([]);for(const e of r.elements.filter(e=>e.id==='body'||e.id==='question'||e.id.startsWith('option-')))expect(e.y+e.h).toBeLessThanOrEqual(990);}
 expect(compact(collapseMCQFlows(deck).slides[0].text)).toBe(compact(original));
 const before=deck.slides.length;deck=flowMCQContent(styleWithPassageFlow(deck,deck.slides[0].id,true,{size:20,optionSize:20}),templates);expect(deck.slides.length).toBeLessThan(before);
 expect(compact(collapseMCQFlows(deck).slides[0].text)).toBe(compact(original));
 const answerPages=deck.slides.filter(s=>s.correctOption!==undefined);expect(answerPages.length).toBeGreaterThan(0);for(const s of answerPages)expect(resolveSlide(deck,s,templates,0).elements.find(e=>e.id==='option-'+s.correctOption)?.text).toMatch(/^D\./);
});
it('exports translated directions/passages and every option in the same continuation order as preview',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{
  const t=structuredClone(templates);for(const v of ['dark','light'] as const)for(const s of t[v].slides)for(const item of s.items)if(item.src)item.src='data:image/jpeg;base64,'+fs.readFileSync('public'+item.src).toString('base64');
  const p=deck('before'),entries=await translateEntries(languageEntries(p),'both',translate,signal(),()=>{}),next=applyLanguageEntries(p,entries,'both',t);
  const blob=await exportDeck(next,t,{format:'editable',range:'all',answers:false,notes:false},()=>{}),zip=await JSZip.loadAsync(await blob.arrayBuffer());expect(zip.file(/^ppt\/slides\/slide\d+\.xml$/)).toHaveLength(next.slides.length);
  for(const [i,s] of next.slides.entries()){const doc=new JSDOM(await zip.file(`ppt/slides/slide${i+1}.xml`)!.async('string'),{contentType:'text/xml'}).window.document,text=compact([...doc.getElementsByTagNameNS('*','t')].map(n=>n.textContent).join(' '));for(const e of resolveSlide(next,s,t,i).elements.filter(e=>e.id==='body'||e.id==='passage'||e.id==='question'||e.id.startsWith('option-')))expectContentElement(doc,e);}
 }finally{vi.unstubAllGlobals();}
});

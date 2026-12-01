import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {blankSlide,newProject,type TemplateSet} from '../src/model';
import {resolveSlide} from '../src/layout';
import {changeTextPlacement,dragText,placeText,validateTextPlacements} from '../src/textPlacement';
import {answerOverlays} from '../src/answers';
import {exportDeck} from '../src/exporter';
import {exportProject,importProject} from '../src/storage';
import {ensureClassSlides,fixedSlot} from '../src/classSlides';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
function sample(){const p=newProject();p.theme.mode='custom';p.slides=[{...blankSlide(),layout:'mcq',text:'Q1. Where does he live?\nवह कहाँ रहता है?\nA. First / पहला\nB. Second / दूसरा',correctOption:1,answerReveal:true}];return p;}
it('moves and scales existing bilingual text without changing source, other content or line breaks',()=>{
 const p=sample(),s=p.slides[0],r=resolveSlide(p,s,templates,0),q=r.elements.find(e=>e.id==='question')!;
 const moved=changeTextPlacement(p,s.id,false,q.id,dragText(q,'move',120,70),(s,i)=>resolveSlide(p,s,templates,i).elements),next=resolveSlide(moved,moved.slides[0],templates,0),newQ=next.elements.find(e=>e.id==='question')!;
 expect(newQ.x).toBe(q.textOrigin!.x+120);expect(newQ.y).toBe(q.y+70);expect(newQ.size).toBe(q.size);expect(newQ.lines).toEqual(q.lines);expect(next.elements.filter(e=>e.id!==q.id)).toEqual(r.elements.filter(e=>e.id!==q.id));expect(moved.slides[0].text).toBe(s.text);
 const enlarged=placeText(newQ,dragText(newQ,'se',newQ.w*.2,newQ.h*.2));expect(enlarged.size).toBeCloseTo(q.size!*1.2);expect(enlarged.x).toBe(newQ.x);expect(enlarged.lines).toEqual(q.lines);
 const shrunk=placeText(enlarged,dragText(enlarged,'nw',enlarged.w*.25,enlarged.h*.25));expect(shrunk.size).toBeLessThan(enlarged.size!);expect(shrunk.x+shrunk.w).toBeCloseTo(enlarged.x+enlarged.w);expect(shrunk.y+shrunk.h).toBeCloseTo(enlarged.y+enlarged.h);
});
it('keeps dragged/resized text on the slide and can reset exact automatic geometry',()=>{
 const p=sample(),s=p.slides[0],q=resolveSlide(p,s,templates,0).elements.find(e=>e.id==='question')!;
 const edge=placeText(q,dragText(q,'move',99999,99999));expect(edge.x+edge.w).toBeLessThanOrEqual(1920);expect(edge.y+edge.h).toBeLessThanOrEqual(1080);
 const tiny=placeText(q,dragText(q,'se',-99999,-99999));expect(tiny.size).toBeGreaterThanOrEqual(8);expect(tiny.w).toBeGreaterThan(0);
 const changed=changeTextPlacement(p,s.id,false,q.id,{dx:10,dy:20,scale:.7},(s,i)=>resolveSlide(p,s,templates,i).elements),reset=changeTextPlacement(changed,s.id,false,q.id,null,(s,i)=>resolveSlide(changed,s,templates,i).elements);
 expect(resolveSlide(reset,reset.slides[0],templates,0).elements).toEqual(resolveSlide(p,s,templates,0).elements);
});
it('applies selected/all scope only to matching unlocked text and preserves fixed slides',()=>{
 const p=ensureClassSlides(sample());p.slides.splice(3,0,{...p.slides[2],id:'second'},{...blankSlide(),id:'no-question'},{...p.slides[2],id:'locked',locked:true});
 const selected=p.slides[2],all=changeTextPlacement(p,selected.id,true,'question',{dx:30,dy:40,scale:.8},(s,i)=>resolveSlide(p,s,templates,i).elements);
 expect(all.slides[2].textPlacements?.question).toEqual(all.slides[3].textPlacements?.question);expect(all.slides.filter(s=>fixedSlot(s)||s.locked||s.id==='no-question').every(s=>!s.textPlacements)).toBe(true);
 const one=changeTextPlacement(all,selected.id,false,'question',{dx:50,dy:10,scale:1},(s,i)=>resolveSlide(all,s,templates,i).elements);expect(one.slides[3]).toBe(all.slides[3]);
});
it('moves a theory point together with its bullet while leaving the matching language in place',()=>{
 const p=sample();p.style={...p.style,contentPlacement:'side-by-side',bullets:true};const s={...blankSlide(),layout:'theory' as const,theory:{title:''},text:'पहला बिंदु।\nFirst point.'};p.slides=[s];
 const old=resolveSlide(p,s,templates,0),id='theory-item-0',next=changeTextPlacement(p,s.id,false,id,{dx:40,dy:30,scale:.8},(s,i)=>resolveSlide(p,s,templates,i).elements),r=resolveSlide(next,next.slides[0],templates,0);
 const bullet=old.elements.find(e=>e.id==='theory-bullet-0')!,changed=r.elements.find(e=>e.id===bullet.id)!,item=r.elements.find(e=>e.id===id)!;
 expect(changed.size).toBeCloseTo(bullet.size!*.8);expect(changed.y).toBe(item.y);expect(r.elements.find(e=>e.id===id+'-en')).toEqual(old.elements.find(e=>e.id===id+'-en'));
});
it('round-trips transforms in portable backups and rejects invalid dimensions',async()=>{
 const p=sample();p.slides[0].textPlacements={question:{dx:100,dy:30,scale:.9}};
 const restored=await importProject(new File([await(await exportProject(p)).arrayBuffer()],'text-position.zip'));expect(restored.slides).toEqual(p.slides);
 for(const value of [{question:{dx:NaN,dy:0,scale:1}},{question:{dx:0,dy:0,scale:-1}},[]])expect(()=>validateTextPlacements(value)).toThrow();
});
it('exports matching editable positions, fonts and answer-reveal geometry',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>({getContext:()=>null})});
 try{const p=sample();p.slides[0].textPlacements={question:{dx:50,dy:30,scale:.8},'option-1':{dx:70,dy:80,scale:1.25}};const r=resolveSlide(p,p.slides[0],templates,0),answer=answerOverlays(p.slides[0],r)[0];expect(answer.size).toBe(p.style.optionSize*1.25);
 const blob=await exportDeck(p,templates,{format:'editable',range:'all',answers:false,notes:false,clickAnswers:true},()=>{}),zip=await JSZip.loadAsync(await blob.arrayBuffer()),doc=new JSDOM(await zip.file('ppt/slides/slide1.xml')!.async('string'),{contentType:'text/xml'}).window.document;
 for(const id of ['question','option-1']){const e=r.elements.find(e=>e.id===id)!,shape=[...doc.getElementsByTagNameNS('*','sp')].find(s=>s.getElementsByTagNameNS('*','cNvPr')[0]?.getAttribute('name')==='ClassSlide Text '+id)!,off=shape.getElementsByTagNameNS('*','off')[0],ext=shape.getElementsByTagNameNS('*','ext')[0];expect(Number(off.getAttribute('x'))/6350).toBeCloseTo(e.x,3);expect(Number(off.getAttribute('y'))/6350).toBeCloseTo(e.y,3);expect(Number(ext.getAttribute('cx'))/6350).toBeCloseTo(e.w,3);expect(Number(ext.getAttribute('cy'))/6350).toBeCloseTo(e.h,3);expect(shape.getElementsByTagNameNS('*','rPr')[0].getAttribute('sz')).toBe(String(Math.round(e.size!*100)));}
 expect(doc.documentElement.textContent).toContain('दूसरा');expect([...doc.getElementsByTagNameNS('*','cNvPr')].filter(e=>e.getAttribute('name')==='ClassSlide Answer Reveal')).toHaveLength(1);
 }finally{vi.unstubAllGlobals();}
});

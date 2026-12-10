import {it,expect,vi} from 'vitest';import fs from 'node:fs';import JSZip from 'jszip';import {createCanvas} from '@napi-rs/canvas';
import {emojiRuns,EMOJI_FONT} from '../src/emoji';import {highlightedRuns} from '../src/textHighlight';import {nativeText} from '../src/nativeText';import {newProject,blankSlide,type Element,type TemplateSet} from '../src/model';import {createTheorySlides} from '../src/theory';import {exportDeck} from '../src/exporter';
const example='📋 INDEX · 📚 Books ✅ ⚠️ 👩🏽‍🏫 🇮🇳 1️⃣';
it('keeps emoji graphemes whole and selects the emoji font instead of the Hindi/English face',()=>{
 expect(emojiRuns(example).filter(r=>r.emoji).map(r=>r.text)).toEqual(['📋','📚','✅','⚠️','👩🏽‍🏫','🇮🇳','1️⃣']);
 const element:Element={id:'body',kind:'text',x:0,y:0,w:1000,h:100,text:example,font:'Kokila',hindiFont:'Mangal',englishFont:'Aptos'};
 expect(highlightedRuns(element).map(r=>r.text).join('')).toBe(example);for(const run of highlightedRuns(element).filter(r=>r.text==='📋'||r.text==='👩🏽‍🏫'))expect(run.font).toBe(EMOJI_FONT);
 expect(nativeText(element).map(r=>r.text).join('')).toBe(example);
 const p=newProject();p.source='# 📋 INDEX\n\n📚 Books, authors and years are listed below.';const result=createTheorySlides(p,'theory-bullets');expect(result.slides.map(s=>s.theory?.title+' '+s.text).join(' ')).toContain('📋 INDEX');expect(result.slides.map(s=>s.text).join(' ')).toContain('📚 Books');
});
it('embeds portable emoji pictures and keeps nearby words editable, including table cells',async()=>{
 vi.stubGlobal('document',{fonts:{load:async()=>[],ready:Promise.resolve()},getElementById:()=>null,createElement:()=>createCanvas(1,1)});
 try{const p=newProject();p.theme.mode='custom';p.slides=[{...blankSlide(),layout:'steps',text:example},{...blankSlide(),layout:'table',blocks:[{id:'table',kind:'table',text:'',answer:'',group:0,rows:[['Icon','Topic'],['📚','Books']]}]}];const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
  const zip=await JSZip.loadAsync(await(await exportDeck(p,templates,{format:'editable',range:'all',answers:false,notes:false},()=>{})).arrayBuffer());const xml=await zip.file('ppt/slides/slide1.xml')!.async('string');expect(xml).toContain('INDEX');expect(xml).toContain('Books');expect(xml.match(/name="[^"<>]* Emoji"/g)).toHaveLength(7);expect(xml).toContain('descr="📋"');expect(await zip.file('ppt/slides/slide2.xml')!.async('string')).toContain('ClassSlide Table Cell');expect(Object.keys(zip.files).filter(path=>path.startsWith('ppt/media/')&&path.endsWith('.png')).length).toBeGreaterThanOrEqual(7);
 }finally{vi.unstubAllGlobals();}
});

import {it,expect} from 'vitest';
import fs from 'node:fs';
import {createAsIsSlides,autoFlowAsIs} from '../src/asIsContent';
import {styleWithPassageFlow} from '../src/passageFlow';
import {newProject,type TemplateSet} from '../src/model';
import {resolveSlide} from '../src/layout';
import {auditSources} from '../src/parser';
import {ensureClassSlides} from '../src/classSlides';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const text='  **Heading**\n\nDirections: Keep all content.\n1. What is 2 + 2?\nA) 4\nB) 5\nAnswer: A\nExplanation: Two plus two is four.\n\nName\tValue\nInput: 2 7 4\nStep I: 7 4 2\n$12$\n---\nहिंदी का पूरा पाठ।\nEnglish text also remains.\n\n';
it('keeps all words, answers, explanations, whitespace, symbols and order exactly',()=>{
 const source=text.repeat(8),p=createAsIsSlides({...newProject(),source});expect(p.contentMode).toBe('as-is');expect(p.slides.length).toBeGreaterThan(1);expect(p.slides.map(s=>s.text).join('')).toBe(source);expect(auditSources(p).missing).toEqual([]);const resolved=p.slides.map((s,i)=>resolveSlide(p,s,templates,i));expect(resolved.flatMap(s=>s.warnings)).toEqual([]);for(const r of resolved){const body=r.elements.find(e=>e.id==='body')!;expect(body.justifiedLines).toBeUndefined();expect(r.elements.some(e=>e.kind==='equation')).toBe(false);}
});
it('reflows unchanged content on font changes without combining/filtering it as MCQs',()=>{
 const source=text.repeat(5),p=ensureClassSlides(createAsIsSlides({...newProject(),source})),selected=p.slides[3].id,large=autoFlowAsIs(styleWithPassageFlow(p,selected,true,{size:32})),small=autoFlowAsIs(styleWithPassageFlow(large,selected,true,{size:18}));expect(small.slides.length).toBeLessThan(large.slides.length);expect(small.slides.filter(s=>s.preserveSource).map(s=>s.text).join('')).toBe(source);expect(small.slides.filter(s=>s.preserveSource).every(s=>s.layout==='steps')).toBe(true);expect(autoFlowAsIs(small)).toBe(small);expect(small.slides.at(-1)?.fixedSlot).toBe('closing');
});
it('preserves direct editing of an as-is page when it reflows',()=>{
 let p=createAsIsSlides({...newProject(),source:text.repeat(3)});const edited=p.slides[0];edited.edits.body=edited.text.replace('**Heading**','MY HEADING');p=autoFlowAsIs(styleWithPassageFlow(p,edited.id,true,{size:20}));expect(p.slides.map(s=>s.text).join('')).toBe(text.repeat(3).replace('**Heading**','MY HEADING'));
});
it('offers As is in the generation selector and removes the Content treatment panel',()=>{
 const app=fs.readFileSync('src/App.tsx','utf8');expect(app).toContain('<option value="as-is">As is · पूरा कंटेंट</option>');expect(app).not.toContain('<ContentRefine');expect(app).not.toContain('Content treatment');
});

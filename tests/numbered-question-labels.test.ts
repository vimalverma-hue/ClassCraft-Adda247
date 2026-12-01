import {it,expect} from 'vitest';
import fs from 'node:fs';
import {extractMCQs} from '../src/mcq';
import {createMCQDeck} from '../src/mcqSlides';
import {createAsIsSlides} from '../src/asIsContent';
import {newProject,type TemplateSet} from '../src/model';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
const text='6. Questions\n\nWhich of the following conjunctions can fit in blank D?\nA. Although\nB. Because\nC. Unless\nD. And\n\n7. Question\nWhich word belongs in the next blank?\nA. If\nB. Or\nC. So\nD. Yet\nAnswer key\n6-B, 7-C';
it('recognizes 6. Questions and 7. Question with their following stems and answers',()=>{
 const result=extractMCQs(text);expect(result.questions.map(q=>q.number)).toEqual(['6','7']);expect(result.questions.map(q=>q.question)).toEqual(['6. Which of the following conjunctions can fit in blank D?','7. Which word belongs in the next blank?']);expect(result.questions.map(q=>q.correctOption)).toEqual([1,2]);const p=createMCQDeck({...newProject(),source:text},templates).project;expect(p.slides).toHaveLength(2);expect(p.slides.every(s=>s.layout==='mcq'&&s.blocks.length===1)).toBe(true);
});
it('keeps the literal numbered labels when As is is chosen',()=>{
 const p=createAsIsSlides({...newProject(),source:text});expect(p.slides.map(s=>s.text).join('')).toBe(text);
});

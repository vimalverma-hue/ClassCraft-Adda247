import {it,expect} from 'vitest';
import fs from 'node:fs';
import {newProject,type TemplateSet} from '../src/model';
import {createMCQDeck} from '../src/mcqSlides';
import {resolveSlide} from '../src/layout';

const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
it.each([[15,30],[30,15],[15,15]])('preserves chosen body %s and options %s sizes when creating MCQs',(size,optionSize)=>{
 const p=newProject();p.style={...p.style,size,optionSize};p.source='Q1. Choose the correct answer?\nA. First\nB. Second';
 const deck=createMCQDeck(p,templates).project,r=resolveSlide(deck,deck.slides[0],templates,0);
 expect(r.elements.find(e=>e.id==='question')?.size).toBe(size);
 expect(r.elements.find(e=>e.id==='option-0')?.size).toBe(optionSize);
});

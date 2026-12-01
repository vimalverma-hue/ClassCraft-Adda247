import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import {newProject,blankSlide,type TemplateSet} from '../src/model';
import {styleWithPassageFlow} from '../src/passageFlow';
import {applyLabelColour} from '../src/labelColour';
import {reflowChanges} from '../src/reflowChanges';
import {onlyPaintChanges} from '../src/paintChanges';
import {createPreviewResolver} from '../src/previewCache';
import {createSourceAuditor} from '../src/sourceAuditCache';
import * as layout from '../src/layout';
import * as fitting from '../src/autoFitText';
const t=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
function deck(){const p=newProject();p.theme.mode='custom';p.slides=Array.from({length:150},(_,i)=>({...blankSlide(),layout:'theory' as const,theory:{title:'Topic '+i},text:'भारत का संविधान सर्वोच्च कानून है।\nThe Constitution is the supreme law.',style:{bullets:true}}));return p;}
it('colour dragging never fits or repaginates selected/all slides',()=>{
 const fit=vi.spyOn(fitting,'autoFitText');try{let p=deck();
  for(const all of [false,true])for(const key of ['headingColor','bulletColor','color'] as const)for(const color of ['#ff0000','#00ff00','#0000ff']){
   const changed=styleWithPassageFlow(p,p.slides[0].id,all,{[key]:color}),next=reflowChanges(changed,p,t);expect(next).toBe(changed);expect(next.slides.map(s=>s.id)).toEqual(p.slides.map(s=>s.id));p=next;
  }
  expect(reflowChanges(applyLabelColour(p,'#ffe600'),p,t).style.labelColor).toBe('#ffe600');expect(fit).not.toHaveBeenCalled();
  expect(onlyPaintChanges(styleWithPassageFlow(p,p.slides[0].id,true,{size:18}),p)).toBe(false);
  expect(onlyPaintChanges({...p,slides:[{...p.slides[0],text:'Edited content'},...p.slides.slice(1)]},p)).toBe(false);
 }finally{fit.mockRestore();}
});
it('resolves only requested previews and paints the latest colour when an offscreen slide becomes visible',()=>{
 const spy=vi.spyOn(layout,'resolveSlide');try{const p=deck(),resolve=createPreviewResolver(),old=resolve(p,t);expect(spy).not.toHaveBeenCalled();expect(old[0].elements.length).toBeGreaterThan(0);expect(spy).toHaveBeenCalledTimes(1);
  const changed=styleWithPassageFlow(p,p.slides[0].id,true,{headingColor:'#ffff00'}),next=resolve(changed,t);expect(spy).toHaveBeenCalledTimes(1);expect(next[149].elements.find(e=>e.id==='theory-title')!.color).toBe('#ffff00');expect(spy).toHaveBeenCalledTimes(2);expect(next[149]).toBe(next[149]);expect(spy).toHaveBeenCalledTimes(2);
 }finally{spy.mockRestore();}
});
it('reuses the source audit for colour changes but invalidates it for changed content',()=>{
 const p=deck(),audit=createSourceAuditor(),first=audit(p),changed=applyLabelColour(p,'#ffe600');expect(audit(changed)).toBe(first);expect(audit({...changed,source:'Q1. New question?\nA. One\nB. Two'})).not.toBe(first);
});

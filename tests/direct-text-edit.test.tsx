// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import fs from 'node:fs';
import {SlideCanvas} from '../src/SlideCanvas';
import {newProject,blankSlide,type TemplateSet} from '../src/model';
import {createMCQDeck} from '../src/mcqSlides';
import {resolveSlide} from '../src/layout';
import {revealAnswer} from '../src/answers';
import {inlineEditingValue,replaceInlineText} from '../src/inlineEditing';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
it.each(['dark','light'] as const)('single-click edits %s text even with an unrelated selection, including the revealed answer',async variant=>{
 (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);vi.stubGlobal('requestAnimationFrame',(fn:()=>void)=>{fn();return 0;});
 const p=newProject();p.theme.variant=variant;p.source='Which word fits?\na. First\nb. Second\nc. Third\nAnswer: b';const deck=createMCQDeck(p,templates).project,s=deck.slides[0];
 const host=document.createElement('div');document.body.appendChild(host);const root=createRoot(host),edit=vi.fn();
 try{
  await act(async()=>root.render(<SlideCanvas slide={revealAnswer(s,resolveSlide(deck,s,templates,0))} editable onEdit={edit}/>));
  const outside=document.createElement('p');outside.textContent='Other selected text';host.appendChild(outside);const range=document.createRange();range.selectNodeContents(outside);window.getSelection()!.removeAllRanges();window.getSelection()!.addRange(range);
  for(const [id,target,text] of [['question','question','Q.1 नया सवाल / New question?'],['option-0','option-0','a. New option'],['answer-reveal','option-1','b. Edited answer']]){
   const el=host.querySelector('[data-element="'+id+'"]') as HTMLElement;await act(async()=>el.click());expect(el.closest('[contenteditable]')?.getAttribute('contenteditable')).toBe('true');
   await act(async()=>{el.textContent=text;el.dispatchEvent(new FocusEvent('focusout',{bubbles:true}));});expect(edit).toHaveBeenLastCalledWith(target,text);
  }
 }finally{await act(async()=>root.unmount());host.remove();vi.restoreAllMocks();vi.unstubAllGlobals();delete(globalThis as any).IS_REACT_ACT_ENVIRONMENT;}
});

it.each(['dark','light'] as const)('keeps bilingual question alignment and label colours when selecting, editing and resizing %s text',async variant=>{
 (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
 const p=newProject();p.theme.variant=variant;p.style.labelColor=variant==='dark'?'#ffff00':'#e91b2f';p.style.questionLanguageOrder='en-first';
 const wording='Q1. E lives and cooks on the floor.\nE मंजिल पर रहता है और पकाता है।';
 const s={...blankSlide(),layout:'mcq' as const,text:wording+'\nA. second; hen / दूसरी; मुर्गी\nB. fourth; Crab / चौथी; केकड़ा',textPlacements:{question:{dx:20,dy:10,scale:.9}}};
 p.slides=[s];const slide=resolveSlide(p,s,templates,0),q=slide.elements.find(e=>e.id==='question')!;
 // Imported source can contain indent that is absent from the rendered question.
 q.inlineEdit={source:wording.replace('\n','\n       '),start:0,end:wording.length+7,text:wording.replace('\n','\n       '),prefix:''};
 const host=document.createElement('div');document.body.appendChild(host);const root=createRoot(host),edit=vi.fn(),move=vi.fn();
 try{
  await act(async()=>root.render(<SlideCanvas slide={slide} editable selected="question" onInlineEdit={edit} onTextPlacementChange={move}/>));
  for(const id of ['question','option-0']){
   const el=host.querySelector('[data-element="'+id+'"]') as HTMLElement,before=el.textContent,colour=(el.querySelector('span[style*="color:"]') as HTMLElement)!.style.color,position=el.style.left;
   expect(colour).not.toBe('');await act(async()=>el.click());
   expect(el.textContent?.replace(/\n/g,'')).toBe(before?.replace(/\n/g,''));expect((el.querySelector('span[style*="color:"]') as HTMLElement)!.style.color).toBe(colour);expect(el.style.left).toBe(position);expect(el.style.textAlign).toBe('left');if(id==='question'){expect(el.style.paddingLeft).toBe(q.questionInset+'px');expect(el.style.textIndent).toBe(-q.questionInset!+'px');}
   expect(el.textContent).not.toMatch(/\n[ \t]+/);expect(el.closest('[contenteditable]')?.getAttribute('contenteditable')).toBe('true');
   await act(async()=>el.dispatchEvent(new FocusEvent('focusout',{bubbles:true})));expect(edit).not.toHaveBeenCalled();
  }
  const el=host.querySelector('[data-element="question"]') as HTMLElement;await act(async()=>el.click());
  await act(async()=>{el.textContent=wording.replace('cooks','works');el.dispatchEvent(new FocusEvent('focusout',{bubbles:true}));});
  expect(edit).toHaveBeenCalledOnce();expect(replaceInlineText(edit.mock.calls[0][0],edit.mock.calls[0][1])).toBe(wording.replace('cooks','works'));
  expect(inlineEditingValue({...q,inlineEdit:undefined,text:'Q1.\nE lives here.\n    E यहाँ रहता है।'})).toBe('Q1. E lives here.\nE यहाँ रहता है।');
 }finally{await act(async()=>root.unmount());host.remove();vi.restoreAllMocks();delete(globalThis as any).IS_REACT_ACT_ENVIRONMENT;}
});

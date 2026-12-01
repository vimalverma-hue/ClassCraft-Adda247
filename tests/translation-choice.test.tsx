// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {TranslationChoice,useTranslationEngine} from '../src/TranslationChoice';
function Choice(){return <TranslationChoice {...useTranslationEngine()}/>;}
it.each([true,false])('defaults to On this device when cloud availability is %s without changing a later selection',async available=>{
 (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;let respond!:(r:Response)=>void;
 const fetcher=vi.fn(()=>new Promise<Response>(resolve=>{respond=resolve;}));vi.stubGlobal('fetch',fetcher);
 const host=document.createElement('div');document.body.appendChild(host);const root=createRoot(host);
 try{
  await act(async()=>root.render(<Choice/>));const select=host.querySelector('select')!;
  expect(select.value).toBe('device');expect(select.selectedOptions[0].textContent).toBe('On this device');
  await act(async()=>{select.value='online';select.dispatchEvent(new Event('change',{bubbles:true}));});
  await act(async()=>respond(Response.json({available,provider:'Gemini'})));
  expect(select.value).toBe('online');expect([...select.options].some(o=>o.value==='cloud')).toBe(available);
  expect(fetcher).toHaveBeenCalledTimes(1);
  await act(async()=>{select.value='device';select.dispatchEvent(new Event('change',{bubbles:true}));});expect(select.value).toBe('device');
 }finally{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals();delete(globalThis as any).IS_REACT_ACT_ENVIRONMENT;}
});

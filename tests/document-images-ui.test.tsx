// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {ContentImport} from '../src/ContentImport';
const state=vi.hoisted(()=>({text:'Imported question',fail:false}));
vi.mock('../src/documentImages',()=>({extractDocumentImages:async()=>({images:[{asset:{id:'picture',name:'Diagram.png',data:'data:image/png;base64,aA==',width:300,height:200},sourceName:'notes.docx',anchor:'Imported question'}],warnings:[]})}));
class WorkerMock{
 onmessage:((e:{data:unknown})=>void)|null=null;onerror=null;
 postMessage(){queueMicrotask(()=>this.onmessage?.({data:state.fail?{type:'error',message:'No readable text'}:{type:'result',result:{name:'notes.docx',text:state.text,warnings:[]}}}));}terminate(){}
}
it('imports selected document images together with text and accepts image-only documents',async()=>{
 (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;vi.stubGlobal('Worker',WorkerMock);const host=document.createElement('div'),root=createRoot(host),onImport=vi.fn(async()=>{});document.body.appendChild(host);
 const button=(text:string)=>[...host.querySelectorAll('button')].find(b=>b.textContent===text)!;
 const upload=async()=>{const input=host.querySelector('input[type=file]')!;Object.defineProperty(input,'files',{configurable:true,value:[{name:'notes.docx',size:1,arrayBuffer:async()=>new ArrayBuffer(1)}]});await act(async()=>input.dispatchEvent(new Event('change',{bubbles:true})));};
 try{
  await act(async()=>root.render(<ContentImport onImport={onImport}><textarea/></ContentImport>));await upload();
  expect(host.querySelectorAll('.imported-image-grid img')).toHaveLength(1);await act(async()=>button('Use as content').click());
  expect(onImport).toHaveBeenLastCalledWith('Imported question',false,[expect.objectContaining({asset:expect.objectContaining({id:'picture'})})]);
  await upload();await act(async()=>(host.querySelector('[aria-label="Import Diagram.png"]') as HTMLInputElement).click());await act(async()=>button('Append to content').click());expect(onImport).toHaveBeenLastCalledWith('Imported question',true,[]);
  state.fail=true;await upload();expect(button('Use as content').disabled).toBe(false);await act(async()=>button('Use as content').click());expect(onImport).toHaveBeenLastCalledWith('',false,[expect.objectContaining({asset:expect.objectContaining({id:'picture'})})]);
 }finally{state.fail=false;await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals();delete(globalThis as any).IS_REACT_ACT_ENVIRONMENT;}
});

import type {Element,Slide} from './model';
import {paragraphRunLines} from './paragraphLayout';
import {measure} from './parser';
import {editSelectedContent} from './contentActions';
import {inlineEditingValue,replaceInlineText} from './inlineEditing';

export const CONTENT_TEXT_BOX='slide-content';
/** Header, added text, artwork and answer animations remain independent objects. */
export function isContentText(e:Element){
 return e.kind==='text'&&!e.textBox&&/^(question(?:-|$)|option-|body(?:-|$)|passage(?:-|$)|theory-(?:title|item-|bullet-))/.test(e.id);
}
export function contentTextBox(elements:Element[]):Element|undefined{
 const parts=elements.filter(isContentText);if(!parts.length)return;
 const x=Math.min(...parts.map(e=>e.x)),y=Math.min(...parts.map(e=>e.y));
 const w=Math.max(...parts.map(e=>e.x+e.w))-x,h=Math.max(...parts.map(e=>e.y+paragraphRunLines(e).length*(e.size||26)*2*(e.lineHeight||1.35)))-y;
 const size=Math.max(...parts.map(e=>e.size||26));
 return{id:CONTENT_TEXT_BOX,kind:'text',x,y,w,h,size,editable:true,textOrigin:{x,y,w,h,size},text:parts.map(e=>e.text||'').join('\n')};
}
export function transformContent(elements:Element[],from:Element,to:Element){
 const ratio=to.w/from.w;
 return elements.map(e=>!isContentText(e)?e:{...e,x:to.x+(e.x-from.x)*ratio,y:to.y+(e.y-from.y)*ratio,w:e.w*ratio,h:e.h*ratio,size:(e.size||26)*ratio,questionInset:e.questionInset?e.questionInset*ratio:undefined});
}
export type ContentEdit={element:Element;text:string};
/** Apply all changed fragments in one transaction, including two halves of one source pair. */
export function editContentTextBox(slide:Slide,changes:ContentEdit[]):Slide{
 const replacement=changes.find(c=>c.element.id===CONTENT_TEXT_BOX);
 if(replacement)return{...slide,text:replacement.text,blocks:[],theory:undefined,preserveSource:slide.layout==='mcq'?false:true,asIsFlow:undefined,theoryFlow:undefined,theoryLanguages:undefined,passageFlow:undefined,mcqFlow:undefined,languages:undefined,mcqContext:undefined,continuation:undefined,correctOption:undefined,edits:Object.fromEntries(Object.entries(slide.edits).filter(([key])=>key==='heading'))};
 const groups=new Map<string,ContentEdit[]>();
 for(const change of changes){const e=change.element,key=(e.editId||e.id)+':'+(e.contentIndex??'');groups.set(key,[...(groups.get(key)||[]),change]);}
 let result=slide;
 for(const edits of groups.values()){
  const first=edits[0].element;
  if(edits.every(edit=>edit.element.inlineEdit&&edit.element.inlineEdit.source===first.inlineEdit?.source)){
   let source=first.inlineEdit!.source;
   for(const {element:e,text} of edits.sort((a,b)=>b.element.inlineEdit!.start-a.element.inlineEdit!.start)){
    const range=e.inlineEdit!,value=range.prefix&&text.startsWith(range.prefix)?text.slice(range.prefix.length):text;
    source=source.slice(0,range.start)+value+source.slice(range.end);
   }
   result=editSelectedContent(result,first,source);
  }else for(const {element,text} of edits)result=editSelectedContent(result,element,replaceInlineText(element,text));
 }
 return result;
}
export {inlineEditingValue};

/** Visual rows allow one native PowerPoint text shape to retain both columns and gaps. */
export function contentTextRows(elements:Element[]){
 const fragments=elements.filter(isContentText).flatMap(e=>paragraphRunLines(e).map(({runs,spacing},line)=>{
  const width=runs.reduce((sum,r)=>sum+measure(r.text,e.size||26,r.font||e.font||'Noto Sans Devanagari',r.bold??e.bold),0);
  const x=e.x+(line?e.questionInset||0:0)+(e.align==='right'?e.w-width:e.align==='center'?(e.w-width)/2:0);
  return{element:e,line,x,y:e.y+line*(e.size||26)*2*(e.lineHeight||1.35),runs,spacing};
 })).sort((a,b)=>a.y-b.y||a.x-b.x);
 const rows:{y:number;parts:typeof fragments}[]=[];
 for(const fragment of fragments){const row=rows.at(-1);if(row&&Math.abs(row.y-fragment.y)<.5)row.parts.push(fragment);else rows.push({y:fragment.y,parts:[fragment]});}
 for(const row of rows)row.parts.sort((a,b)=>a.x-b.x);
 return rows;
}

/** Read one editable surface without losing pasted text or paragraphs created by Enter. */
export function readContentEdits(root:HTMLElement,parts:Element[],frame:Element,locked:string[]):ContentEdit[]{
 const editable=parts.filter(e=>e.editable&&!locked.includes(e.editId||e.id)),values=new Map<string,string[]>();
 const text=(node:Node)=>node instanceof HTMLElement?(node.innerText??node.textContent??''):node.textContent||'';
 let last=editable[0]?.id;
 for(const node of root.childNodes){
  const id=node instanceof HTMLElement?node.dataset.element:undefined;
  if(id&&parts.some(e=>e.id===id)){last=id;values.set(id,[...(values.get(id)||[]),text(node)]);}
  else if(last&&text(node))values.set(last,[...(values.get(last)||[]),text(node)]);
 }
 const known=[...root.querySelectorAll<HTMLElement>('[data-element]')].some(node=>editable.some(e=>e.id===node.dataset.element));
 if(!known&&editable.length===parts.filter(e=>e.editable).length&&!locked.length){if(frame.id!==CONTENT_TEXT_BOX)return editable.map((element,i)=>({element,text:i===0?text(root):''}));return[{element:frame,text:text(root)}];}
 return editable.flatMap(element=>{const value=(values.get(element.id)||[]).join('\n');return value===inlineEditingValue(element)?[]:[{element,text:value}];});
}

/** Keep passage languages independent while MCQs retain their combined box. */
export function contentTextGroups(elements:Element[]){
 const divider=elements.find(e=>e.id==='language-divider');
 const parts=elements.filter(isContentText);
 if(!divider)return [{id:CONTENT_TEXT_BOX,parts}].filter(g=>g.parts.length);
 const left=parts.filter(e=>e.x+e.w<=divider.x+2),right=parts.filter(e=>e.x>=divider.x+divider.w-2);
 const rest=parts.filter(e=>!left.includes(e)&&!right.includes(e));
 return [{id:CONTENT_TEXT_BOX+'-left',parts:left},{id:CONTENT_TEXT_BOX+'-right',parts:right},{id:CONTENT_TEXT_BOX,parts:rest}].filter(g=>g.parts.length);
}

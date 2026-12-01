import type {Element,Slide} from './model';
import {contentUnits} from './bilingualContent';
import {joinQuestionNumber} from './questionText';

/** A question keeps its label on the first line and no copied translation indent. */
export function inlineEditingValue(e:Element){
 const text=e.inlineEdit?.text??e.text??'';
 return (e.editId||e.id)==='question'?joinQuestionNumber(text).replace(/^[\t \u00a0]+/gm,''):text;
}

const compact=(value:string)=>{let text='';const positions:number[]=[];for(let i=0;i<value.length;i++){if(/[\s*#]/u.test(value[i]))continue;text+=value[i];positions.push(i);}return{text,positions};};
/** Bind each visible language/line fragment to its own source range, never the whole page. */
export function bindInlineEditing(s:Slide,elements:Element[]):Element[]{
 const used=new Map<string,{start:number;end:number}[]>(),parts=s.preserveSource?contentUnits(s.edits.body??s.text):[];
 return elements.map(e=>{
  if(e.kind!=='text'||!e.editable||e.textBox)return e;
  const source=s.preserveSource&&e.contentIndex!==undefined?parts[e.contentIndex]||'':e.editText??s.edits[e.editId||e.id]??e.text??'',key=(e.editId||e.id)+':'+(e.contentIndex??'');
  const original=compact(source),visible=e.text||'',candidates=[{text:visible,prefix:''},{text:visible.replace(/^(?:•\s*|[A-E][.)]\s*)/,''),prefix:visible.match(/^(?:•\s*|[A-E][.)]\s*)/)?.[0]||''}];
  for(const candidate of candidates){const needle=compact(candidate.text).text;if(!needle)continue;let from=0;
   while(from<=original.text.length){const at=original.text.indexOf(needle,from);if(at<0)break;const start=original.positions[at],end=original.positions[at+needle.length-1]+1;from=at+1;
    if(used.get(key)?.some(r=>start<r.end&&end>r.start))continue;
    used.set(key,[...(used.get(key)||[]),{start,end}]);return{...e,inlineEdit:{source,start,end,text:candidate.prefix+source.slice(start,end),prefix:candidate.prefix}};
   }
  }
  return e;
 });
}
export function replaceInlineText(e:Element,text:string){const b=e.inlineEdit;if(!b)return text;const value=b.prefix&&text.startsWith(b.prefix)?text.slice(b.prefix.length):text;return b.source.slice(0,b.start)+value+b.source.slice(b.end);}

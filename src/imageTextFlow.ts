import type {Element,Slide} from './model';
import {measure} from './parser';
import {highlightedRuns} from './textHighlight';

export type FlowBox={x:number;y:number;w:number;h:number};
export const hasWrappingImages=(s:Slide)=>!!s.images?.some(i=>i.wrapText);
export const imageObstacles=(s:Slide):FlowBox[]=>(s.images||[]).filter(i=>i.wrapText).map(({placement:p})=>({x:p.x-22,y:p.y-22,w:p.w+44,h:p.h+44}));
export function lineSpaces(box:FlowBox,y:number,h:number,obstacles:FlowBox[]){
 let spans=[{x:box.x,w:box.w}];
 for(const b of obstacles){if(y+h<=b.y||y>=b.y+b.h)continue;spans=spans.flatMap(a=>{const left=Math.max(a.x,b.x),right=Math.min(a.x+a.w,b.x+b.w);return left>=right?[a]:[{x:a.x,w:left-a.x},{x:right,w:a.x+a.w-right}].filter(v=>v.w>0);});}
 return spans;
}
type Row={text:string;x:number;y:number;w:number;h:number;start:number;end:number;paragraphEnd:boolean};
/** Fill each available line interval, returning to the full width above/below a picture. */
export function wrapImageText(e:Element,obstacles:FlowBox[],bottom=Infinity){
 const text=e.text||'',size=e.size||26,lh=size*2*(e.lineHeight||1.35),rows:Row[]=[];let at=Math.max(0,text.search(/\S/)),y=e.y;
 const width=(value:string)=>measure(value,size,e.font||'Noto Sans Devanagari',e.bold,e);
 while(at<text.length&&y+lh<=bottom+.01){
  const spans=lineSpaces(e,y,lh,obstacles).filter(b=>b.w>=Math.min(e.w,Math.max(80,size*4)));
  if(!spans.length){const ends=obstacles.filter(b=>b.y<y+lh&&b.y+b.h>y).map(b=>b.y+b.h);y=ends.length?Math.min(...ends):y+lh;continue;}
  const paragraphEnd=text.indexOf('\n',at),limit=paragraphEnd<0?text.length:paragraphEnd;
  if(at===limit){at++;y+=lh;continue;}
  for(const available of spans){
   const inset=at>0?e.questionInset||0:0,span={x:available.x+inset,w:available.w-inset};if(span.w<=0)continue;
   const start=at;let value='';
   for(const token of text.slice(at,limit).match(/\S+\s*|\s+/g)||[]){
    if(width((value+token).trimEnd())<=span.w){value+=token;at+=token.length;continue;}
    if(value)break;
    const chars=[...new Intl.Segmenter('hi',{granularity:'grapheme'}).segment(token)].map(v=>v.segment);
    for(const c of chars){if(value&&width(value+c)>span.w)break;value+=c;at+=c.length;}break;
   }
   if(at===start)break;
   const end=at,ended=at>=limit;
   rows.push({text:value.trimEnd(),x:span.x,y,w:span.w,h:lh,start,end,paragraphEnd:ended});
   if(ended){if(paragraphEnd>=0)at++;break;}
  }
  y+=lh;
 }
 return{rows,end:at,bottom:y};
}
function fragmentRuns(e:Element,rows:Row[]){
 const input=highlightedRuns(e);
 if(!e.runs&&!e.directionLines?.length&&!e.highlight)return undefined;
 const styles=input.flatMap(run=>[...run.text].filter(c=>!(/\s/u.test(c))).map(()=>({bold:run.bold,color:run.color,font:run.font,highlight:run.highlight}))),out:NonNullable<Element['runs']>=[];
 for(const [i,row] of rows.entries()){
  if(i)out.push({text:'\n'});let at=[...(e.text||'').slice(0,row.start)].filter(c=>!(/\s/u.test(c))).length;
  for(const c of row.text){const style=styles[at]||{};if(!(/\s/u.test(c)))at++;const previous=out.at(-1);if(previous&&previous.bold===style.bold&&previous.color===style.color&&previous.font===style.font&&previous.highlight===style.highlight)previous.text+=c;else out.push({text:c,...style});}
 }return out;
}
const isContent=(e:Element)=>e.kind==='text'&&!e.textBox&&/^(?:body|passage|question|option-\d+|theory-(?:title|item-\d+|bullet-\d+)|line-\d+)(?:$|-)/.test(e.id);
/** Keep paired/column rows together while flowing each column around image intersections. */
export function flowAroundImages(elements:Element[],s:Slide):Element[]{
 if(!hasWrappingImages(s)||elements.some(e=>e.imageFlow))return elements;
 const obstacles=imageObstacles(s),content=elements.filter(isContent),groups:Element[][]=[];
 for(const e of [...content].sort((a,b)=>a.y-b.y||a.x-b.x)){const last=groups.at(-1);if(last&&Math.abs(last[0].y-e.y)<.01)last.push(e);else groups.push([e]);}
 const replacement=new Map<Element,Element[]>();let shift=0;
 for(const group of groups){
  const top=group[0].y,originalBottom=Math.max(...group.map(e=>e.y+(e.lines?.length||1)*(e.size||26)*2*(e.lineHeight||1.35)));let bottom=top+shift;
  // A bullet is attached to its point, including when a full-width image pushes it down.
  const bullets=group.filter(e=>e.id.startsWith('theory-bullet-'));
  for(const e of group.filter(e=>!bullets.includes(e))){
   const ownObstacles=bullets.some(b=>b.id.replace('theory-bullet-','theory-item-')===e.id)?obstacles.map(b=>({...b,w:b.w+42})):obstacles;
   const result=wrapImageText({...e,y:e.y+shift},ownObstacles),chunks:Row[][]=[];
   for(const row of result.rows){const last=chunks.at(-1),prev=last?.at(-1);if(prev&&Math.abs(prev.y+prev.h-row.y)<.01&&prev.x===row.x&&prev.w===row.w)last!.push(row);else chunks.push([row]);}
   const fragments=chunks.map((rows,i):Element=>{const first=rows[0],last=rows.at(-1)!,text=rows.map(r=>r.text).join('\n');return{...e,questionInset:undefined,id:e.id+(i?'-wrap-'+i:''),editId:e.editId||e.id,editText:e.editText??e.text,imageFlow:true,flowParent:{x:e.x,y:e.y+shift,w:e.w,h:e.h},text,lines:rows.map(r=>r.text),runs:fragmentRuns(e,rows),directionLines:undefined,x:first.x,y:first.y,w:first.w,h:last.y+last.h-first.y,justifiedLines:e.align==='justify'||e.justifiedLines?rows.map(r=>!r.paragraphEnd&&/\S\s+\S/.test(r.text)):undefined};});
   replacement.set(e,fragments);bottom=Math.max(bottom,result.bottom);
  }
  for(const e of bullets){const point=group.find(p=>p.id===e.id.replace('theory-bullet-','theory-item-')),first=point&&replacement.get(point)?.[0];replacement.set(e,[{...e,imageFlow:true,x:first?first.x-42:e.x,y:first?.y??e.y+shift}]);}
  shift=bottom-originalBottom;
 }
 return elements.flatMap(e=>replacement.get(e)||[e]);
}

import type {Element} from './model';
import {directionHeading} from './mcqContext';
import {wrap} from './parser';
/** Mark every wrapped row belonging to a Directions heading, not the following prose. */
export function directionLineIndexes(e:Element,continued=false){
 let index=0;const selected:number[]=[];
 for(const [i,line] of (e.text||'').split('\n').entries()){
  const count=wrap(line,e.w,e.size||26,e.font||'Noto Sans Devanagari',e.bold,e).length;
  if(directionHeading.test(line)||(i===0&&continued))for(let row=0;row<count;row++)selected.push(index+row);
  index+=count;
 }
 return selected;
}
export function directionColourRuns<T extends {text:string;color?:string}>(runs:T[],e:Pick<Element,'directionColor'|'directionLines'>):T[]{
 if(!e.directionColor||!e.directionLines?.length)return runs;
 const selected=new Set(e.directionLines);let line=0;
 return runs.flatMap(run=>run.text.split(/(\n)/).filter(Boolean).map(text=>{
  const colored=selected.has(line);if(text==='\n')line++;
  return {...run,text,...(colored?{color:e.directionColor}:{})};
 }));
}

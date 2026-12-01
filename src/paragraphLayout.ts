import type {Element} from './model';
import {wrap,measure} from './parser';
import {highlightedRuns} from './textHighlight';

/** Track soft wraps separately from paragraph endings for browser and native PowerPoint. */
export function paragraphLines(e:Element){
 const lines:string[]=[],justified:boolean[]=[];
 for(const paragraph of (e.text||'').split('\n')){
  const rows=wrap(paragraph,e.w,e.size||26,e.font||'Noto Sans Devanagari',e.bold,e);
  rows.forEach((line,i)=>{lines.push(line);justified.push(i<rows.length-1&&/\S\s+\S/.test(line));});
 }
 if(e.continuesParagraph&&lines.length)justified[justified.length-1]=/\S\s+\S/.test(lines.at(-1)!);
 return{lines,justifiedLines:justified};
}
export function paragraphRunLines(e:Element){
 const lines:ReturnType<typeof highlightedRuns>[]=[[]];
 for(const run of highlightedRuns(e))run.text.split('\n').forEach((text,i)=>{if(i)lines.push([]);if(text)lines.at(-1)!.push({...run,text});});
 return lines.map((runs,index)=>{
  const text=runs.map(r=>r.text).join(''),spaces=(text.match(/ /g)||[]).length,width=runs.reduce((sum,r)=>sum+measure(r.text,e.size||26,r.font||e.font||'Noto Sans Devanagari',r.bold??e.bold),0);
  return{runs,spacing:e.justifiedLines?.[index]&&spaces?Math.max(0,(e.w-width)/spaces):0};
 });
}

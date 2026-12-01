import {bilingualPair} from './questionOrder';
import {translationRows} from './translationRows';

/** Follow language changes, not Word's blank lines (which can fall inside a pair). */
function alternatingPairs(text:string):string[]|undefined{
 const runs:{language:string;text:string}[]=[];let gap='';
 for(const line of text.trim().split('\n')){
  if(!line.trim()){gap+='\n';continue;}
  // Inline bilingual labels already have an explicit boundary of their own.
  if(bilingualPair(line))return;
  const language=/[\u0900-\u097f]/.test(line)?'hi':/[A-Za-z]/.test(line)?'en':'';
  if(!language)return;
  const last=runs.at(-1);
  if(last?.language===language)last.text+='\n'+gap+line;
  else runs.push({language,text:line});
  gap='';
 }
 // Two complete language blocks are handled below, including their paragraph boundaries.
 if(runs.length<4||runs.length%2)return;
 return Array.from({length:runs.length/2},(_,i)=>runs[i*2].text+'\n'+runs[i*2+1].text);
}
/** Paragraph boundaries from Word/PDF must not separate a translation from its source. */
export function contentUnits(text:string,preserveExisting=false):string[]{
 const alternating=alternatingPairs(text);if(alternating)return alternating;
 const blocks=text.trim().split(/\n\s*\n/).filter(v=>v.trim()),result:string[]=[];
 // Detect each already-paired item first. A later slash must never absorb earlier pairs.
 const paired=blocks.map(bilingualPair);
 if(preserveExisting&&paired.some(Boolean))return blocks;
 if(!paired.some(Boolean)){const whole=bilingualPair(text);if(whole)return translationRows(whole.hi,whole.en).map(p=>p.hi+'\n'+p.en);}
 for(let i=0;i<blocks.length;i++){
  const block=blocks[i];
  if(bilingualPair(block)){result.push(block);continue;}
  if(i+1<blocks.length&&bilingualPair(block+'\n'+blocks[i+1])){result.push(block+'\n'+blocks[++i]);continue;}
  // Pasted lists can have alternating languages without empty lines at all.
  const lines=block.split('\n');let paired=false;
  const units:string[]=[];
  for(let j=0;j<lines.length;j++){if(j+1<lines.length&&bilingualPair(lines[j]+'\n'+lines[j+1])){units.push(lines[j]+'\n'+lines[++j]);paired=true;}else units.push(lines[j]);}
  result.push(...(paired?units:[block]));
 }
 return result;
}
export function contentPairAll(text:string){
 const pairs=contentUnits(text).map(bilingualPair);
 if(!pairs.length||pairs.some(p=>!p))return;
 return{hi:pairs.map(p=>p!.hi).join('\n\n'),en:pairs.map(p=>p!.en).join('\n\n')};
}

import {normalizeProse} from './proseText.js';
import {directionHeading} from './directionText.js';
export {directionHeading} from './directionText.js';
export type MCQContext={id:string;text:string;languages?:{renderedText:string;hi?:string;en?:string}};
export type PassageMode='before'|'repeat';

// A direction heading is a boundary, not part of the preceding option.
const answerMetadata=/^\s*(?:ans(?:wer)?|correct\s+(?:answer|option)|उत्तर|सही\s*उत्तर)\s*[:：.\-]/i;
const solutionMetadata=/^\s*(?:explanation|solution|soln?|rationale|व्याख्या|स्पष्टीकरण|समाधान|हल)\s*[:：.\-]/i;
const passageData=/^\s*(?:input|output|step\s+[IVX\d]+|description|information|data|context|note|इनपुट|आउटपुट|चरण|विवरण|जानकारी|सूचना|कथन|सवाल\s+के\s+लिए)\s*[:：.\-]?/i;
const navigation=/^(?:view\s+(?:answer|solution)|show\s+(?:answer|solution)|discuss(?:ion)?|save|bookmark|share|download|advertisement|उत्तर\s*देखें|व्याख्या\s*देखें)\s*[.→:!]*$/i;
const toDigits=(s:string)=>s.replace(/[०-९]/g,c=>String(c.charCodeAt(0)-0x966));
const hash=(s:string)=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return(h>>>0).toString(16);};

/** Unwrap copied prose, but keep instructions, lists and machine data on their own lines. */
export function passageText(lines:string[]):string{
 const out:string[]=[];
 const separate=(s:string)=>directionHeading.test(s)||passageData.test(s)||/^(?:[•●▪*-]\s|\d+[.)]\s|[\d\s,]+$)/.test(s);
 for(const raw of lines){
  const line=raw.trim();if(!line||/^[-—]{3,}$/.test(line))continue;
  const previous=out.at(-1);
  if(previous&&!separate(line)&&!passageData.test(previous)&&!/[.!?।:：]\s*$/.test(previous))out[out.length-1]+=' '+line;
  else out.push(line);
 }
 return normalizeProse(out.join('\n'));
}

function afterAnswer(lines:string[]){
 const kept:string[]=[];let solution=false,answerValue=false;
 for(const line of lines){
  if(answerMetadata.test(line)){answerValue=!line.replace(answerMetadata,'').trim();continue;}
  if(answerValue){answerValue=false;if(/^\s*\(?[A-Ha-hअआइईकखगघ1-8]\)?\s*[).]?\s*$/.test(line))continue;}
  if(solutionMetadata.test(line)){solution=true;continue;}
  if(!line.trim()||/^[-—]{3,}$/.test(line.trim())){solution=false;kept.push(line);continue;}
  if(solution&&!passageData.test(line))continue;
  solution=false;if(!navigation.test(line.trim()))kept.push(line);
 }
 return kept;
}

/** Associate a passage with its question range while preserving Input/Step lines verbatim. */
export function questionContexts(lines:string[],questions:{start:number;end:number;number?:string}[]):(MCQContext|undefined)[]{
 let active:{context:MCQContext;first?:number;last?:number}|undefined;
 return questions.map((q,index)=>{
  const gap=lines.slice(index?questions[index-1].end:0,q.start);
  let heading=-1;gap.forEach((line,i)=>{if(directionHeading.test(line))heading=i;});
  if(heading>=0)active=undefined;
  const candidate=heading>=0?gap.slice(heading):index?afterAnswer(gap):gap;
  const range=heading>=0?toDigits(candidate.slice(0,3).join(' ')).match(/(?:\(?\s*(\d+)\s*[-–—]\s*(\d+)\s*\)?)/):null;
  // Every pre-question gap is considered, including short Input lines and later
  // passages without a heading. Only the previous question's answer tail is excluded.
  {
   const text=passageText(candidate);
   // Plain unlabelled prose is meaningful; isolated chapter names are not passages.
   if(text&&(heading>=0||passageData.test(text)||/[.!?।:]/.test(text)||text.split(/\s+/).length>=6)){
    active={context:{id:'passage-'+index+'-'+hash(text),text},first:range?Number(range[1]):undefined,last:range?Number(range[2]):undefined};
   }
  }
  const number=q.number?Number(toDigits(q.number)):undefined;
  if(active&&number!==undefined&&((active.first!==undefined&&number<active.first)||(active.last!==undefined&&number>active.last)))active=undefined;
  return active?.context;
 });
}

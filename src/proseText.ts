import {directionHeading,separateDirectionText} from './directionText.js';
const language=(text:string)=>/[\u0900-\u097f]/.test(text)?'hi':/[A-Za-z]/.test(text)?'en':'';
const structured=/^\s*(?:column\s*\d|input\s*[:：]|output\s*[:：]|step\s+[IVX\d]+\s*[:：]|चरण\s+[IVX\d]+|सवाल\s+के\s+लिए|[•●▪*-]\s|(?:Q(?:uestion)?\.?\s*)?\d+[.)]\s|\(?[A-Ha-h]\s*[).]\s|[\d\s,]+$)/i;
const shortStatement=(line:string)=>line.trim().split(/\s+/).length<=18&&/[.!?।]\s*$/.test(line);
/** OCR/paste often inserts an empty paragraph after every short statement. */
export function compactTeachingSpacing(text:string):string{
 const lines=text.replace(/\r\n?/g,'\n').split('\n'),out:string[]=[];
 for(let i=0;i<lines.length;i++){
  const line=lines[i].trimEnd();if(line.trim()){out.push(line);continue;}
  let next=i+1;while(next<lines.length&&!lines[next].trim())next++;
  const before=out.at(-1)||'',after=lines[next]||'';
  const related=language(before)===language(after)&&((shortStatement(before)&&shortStatement(after))||(structured.test(before)&&structured.test(after)));
  if(before&&after&&!related)out.push('');i=next-1;
 }
 return out.join('\n');
}
/** Remove copied visual wraps only inside prose; keep headings, lists and bilingual boundaries. */
export function normalizeProse(text:string):string{
 const out:string[]=[];
 for(const raw of compactTeachingSpacing(separateDirectionText(text)).split('\n')){
  const line=raw.trimEnd(),previous=out.at(-1),words=previous?.trim().split(/\s+/).length||0;
  if(line.trim()&&previous?.trim()&&!directionHeading.test(previous)&&!directionHeading.test(line)&&!/[.!?।:：]\s*$/.test(previous)&&!structured.test(line)&&!/^\s*(?:COLUMN\s*\d|Input:|Output:|Step\s)/i.test(previous)&&language(previous)===language(line)&&(words>=10||(words>=6&&!/[.!?।:：]\s*$/.test(previous))))out[out.length-1]=previous.trimEnd()+' '+line.trimStart();
  else out.push(line);
 }
 return out.join('\n');
}

const numberOnly=/^(?:(?:Q(?:uestion)?\.?|प्रश्न(?:\s*संख्या)?)[ \t]*(?:(?:No\.?|Number)[ \t]*)?[:.：\-]?[ \t]*)?(?:\([0-9०-९]+\)|[0-9०-९]+)[ \t]*[).:：\-]?$/i;
const numberedQuestionLabel=/^\s*([0-9०-९]+)\s*[).:：\-]\s*(?:questions?|प्रश्न)\s*[:：.]?\s*$/i;
export const isQuestionNumberLine=(text:string)=>numberOnly.test(text.trim())||numberedQuestionLabel.test(text);

/** Join only the leading question-number line; keep the question's other paragraphs. */
export function joinQuestionNumber(text:string):string{
 const lines=text.split(/\r\n?|\n/);const first=lines.findIndex(line=>line.trim());
 if(first<0||!isQuestionNumberLine(lines[first]))return text;
 let next=first+1;while(next<lines.length&&!lines[next].trim())next++;
 if(next===lines.length||isQuestionNumberLine(lines[next])||/^\s*(?:\(?[A-Ha-hअआइईकखगघ][).:]|\([1-8]\))\s/.test(lines[next]))return text;
 const label=numberedQuestionLabel.exec(lines[first]),prefix=label?label[1]+'.':lines[first].trimEnd();
 return [...lines.slice(0,first),prefix+' '+lines[next].trimStart(),...lines.slice(next+1)].join('\n');
}

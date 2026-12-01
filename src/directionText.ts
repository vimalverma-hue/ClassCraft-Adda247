/** Directions are their own heading in both languages, separate from the passage. */
export const directionHeading=/^\s*(?:directions?\b|(?:shared\s+)?passage\b|दिशा\s*[-–—]?\s*निर्देश|निर्देश\s*(?:[:：(\d०-९])|अनुच्छेद\s*[:：])/i;

// Only split after the complete instruction, never after the range's first colon.
const instructionEnd=/(?:\banswer\b[^\n.!?।]*?\bquestions?(?:\s+(?:(?:given|listed)\s+)?below|\s+(?:that\s+)?follow)?|प्रश्नों?[^\n.!?।]*?उत्तर\s*(?:दें|दे|दीजिए|दीजिये|दिजिए))\s*[:：.!?।]/i;
export function separateDirectionText(text:string):string{
 return text.replace(/\r\n?/g,'\n').split('\n').map(line=>{
  if(!directionHeading.test(line))return line;
  const end=instructionEnd.exec(line);if(!end)return line;
  const at=end.index+end[0].length;
  return line.slice(at).trim()?line.slice(0,at)+'\n'+line.slice(at).trimStart():line;
 }).join('\n');
}

/** Translate the complete instruction separately so engines cannot flatten its break. */
export function directionTranslationParts(text:string):string[]{
 const normalized=separateDirectionText(text),parts:string[]=[];let body='';
 for(const match of normalized.matchAll(/[^\n]*(?:\n+|$)/g)){
  const line=match[0];if(!line)continue;
  if(directionHeading.test(line)){if(body){parts.push(body);body='';}parts.push(line);}else body+=line;
 }
 if(body)parts.push(body);return parts.length?parts:[text];
}

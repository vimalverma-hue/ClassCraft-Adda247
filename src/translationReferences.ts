import type {Language,TranslateText} from './languages';
import {directionTranslationParts} from './directionText';

const digitSets=['0123456789','०१२३४५६७८९','٠١٢٣٤٥٦٧٨٩','۰۱۲۳۴۵۶۷۸۹'];
const digit=(n:string)=>'['+digitSets.map(set=>set[Number(n)]).join('')+']';
const digits=(text:string)=>text.replace(/[०-९٠-٩۰-۹]/g,c=>String(digitSets.find(set=>set.includes(c))!.indexOf(c)));
const separator='[\\s\\u200b-\\u200d_–—-]*';
const letterNames:Record<string,string[]>={A:['ए','ऐ'],B:['बी'],C:['सी'],D:['डी'],E:['ई'],F:['एफ़','एफ'],G:['जी'],H:['एच'],I:['आई'],J:['जे'],K:['के'],L:['एल'],M:['एम'],N:['एन'],O:['ओ'],P:['पी'],Q:['क्यू'],R:['आर'],S:['एस'],T:['टी'],U:['यू'],V:['वी'],W:['डब्ल्यू','डबल यू'],X:['एक्स'],Y:['वाय','वाई'],Z:['ज़ेड','जेड','ज़ी']};
function restoreNatural(text:string,values:string[],source:string){
 const replacements:{start:number;end:number;letter:string}[]=[];
 for(const letter of new Set(values)){
  // Hindi spellings also occur as ordinary words (notably के). Use them only
  // when the entire reference count is exact; otherwise use literal segments.
  const aliases=[letter,...(letter==='K'?[]:letterNames[letter]||[])],pattern='(?<![\\p{L}\\p{N}_])(?:'+aliases.join('|')+')(?![\\p{L}\\p{N}_])',matches=[...text.matchAll(new RegExp(pattern,'gu'))];
  if(matches.length!==values.filter(v=>v===letter).length)return;
  if((letterNames[letter]||[]).some(alias=>source.includes(alias)))return;
  replacements.push(...matches.map(m=>({start:m.index!,end:m.index!+m[0].length,letter})));
 }
 return replacements.sort((a,b)=>b.start-a.start).reduce((s,r)=>s.slice(0,r.start)+r.letter+s.slice(r.end),text);
}
function restore(text:string,markers:string[],values:string[],numeric=false){
 const replacements:{start:number;end:number;letter:string}[]=[];
 for(const [i,marker] of markers.entries()){
  const pattern=numeric?'(?<![0-9०-९٠-٩۰-۹])'+[...marker].map(digit).join('[\\s,，.\\u200b-\\u200d]*')+'(?![0-9०-९٠-٩۰-۹])':[...marker].map(c=>/\d/.test(c)?digit(c):c).join(separator);
  const matches=[...text.matchAll(new RegExp(pattern,'gi'))];if(matches.length!==1)return;
  replacements.push({start:matches[0].index!,end:matches[0].index!+matches[0][0].length,letter:values[i]});
 }
 // Restore by location so translated word order is retained.
 return replacements.sort((a,b)=>b.start-a.start).reduce((result,r)=>result.slice(0,r.start)+r.letter+result.slice(r.end),text);
}
/** Protect identifiers without sending the option labels themselves to translation. */
const translationParts=(text:string)=>directionTranslationParts(text).flatMap(part=>part.split(/(\r?\n(?:[\t ]*\r?\n)*)/));
export const translationParagraphCount=(text:string)=>translationParts(text).filter(part=>part.trim()).length;
export async function translateWithReferences(text:string,from:Language,to:Language,translate:TranslateText,signal?:AbortSignal){
 // Translate one source paragraph/line at a time; no engine can merge its neighbours.
 const parts=translationParts(text);
 const output:string[]=[];
 for(const part of parts){signal?.throwIfAborted();if(!part.trim()){output.push(part);continue;}const value=await translateReferenceText(part.trim(),from,to,translate,signal);if(!value.trim())throw Error('Translation returned empty text. Existing slides are unchanged.');output.push((part.match(/^\s*/)?.[0]||'')+value.trim().replace(/\s*[\r\n]+\s*/g,' ')+(part.match(/\s*$/)?.[0]||''));}
 return output.join('');
}
async function translateReferenceText(text:string,from:Language,to:Language,translate:TranslateText,signal?:AbortSignal){
 const values:string[]=[];
 const masked=text.replace(/(?<![\p{L}\p{N}_])([A-Z])(?![\p{L}\p{N}_])/gu,(letter:string,_:string,offset:number)=>{
  // English articles/pronouns are words; Flat A, person B, and (C) are identifiers.
  if(letter==='I'&&!/(?:flat|floor|option|column|statement|फ्लैट|विकल्प)\s*$/i.test(text.slice(0,offset)))return letter;
  if(letter==='A'&&/^\s+(?:person|man|woman|number|word|sentence|student|teacher|train|car|book|triangle|circle|square|bag|box|machine|shop|certain)\b/i.test(text.slice(offset+1)))return letter;
  const token=`ZXQREF${values.length}QXZ`;values.push(letter);return token;
 });
 signal?.throwIfAborted();const translated=await translate(masked,from,to);signal?.throwIfAborted();
 if(!values.length)return translated;
 const markers=values.map((_,i)=>`ZXQREF${i}QXZ`),restored=restore(translated,markers,values);if(restored!==undefined)return restored;
 // Some engines transliterate unknown words or remove them. Numbers survive those
 // engines much more reliably, while still translating the entire sentence at once.
 // Choose temporary IDs absent from the source, including its formatted numbers.
 const sourceDigits=digits(text).replace(/[^0-9]/g,'');let next=9700001;
 const numeric=values.map(()=>{while(sourceDigits.includes(String(next)))next++;return String(next++);});
 const retrySource=masked.replace(/ZXQREF(\d+)QXZ/g,(_token,index:string)=>numeric[Number(index)]);
 signal?.throwIfAborted();const retried=await translate(retrySource,from,to);signal?.throwIfAborted();
 const recovered=restore(retried,numeric,values,true);if(recovered!==undefined)return recovered;
 // Browser translators often pronounce placeholders, but handle real Flat A / B
 // naturally. Restore those literal letter names in the translated word order.
 const natural=await translate(text,from,to);signal?.throwIfAborted();
 const literal=restoreNatural(natural,values,text);if(literal!==undefined)return literal;
 // Last resort: never send identifiers through the model. Translate the prose
 // between them and reinsert the untouched Latin letters at explicit boundaries.
 const parts=masked.split(/ZXQREF(\d+)QXZ/g),translatedParts:string[]=[];
 for(let i=0;i<parts.length;i++){
  signal?.throwIfAborted();if(i%2){translatedParts.push(values[Number(parts[i])]);continue;}
  const part=parts[i];if(!/[\p{L}]/u.test(part)){translatedParts.push(part);continue;}
  const core=part.trim(),value=(await translate(core,from,to)).trim();signal?.throwIfAborted();
  if(!value||value===core+' '+core||/ZXQREF|97\d{5}/.test(value))break;
  // A service repeating a whole sentence for a fragment is not a safe fallback.
  const introduced=[...new Set(values)].some(letter=>new RegExp('(?<![\\p{L}\\p{N}_])'+letter+'(?![\\p{L}\\p{N}_])','u').test(value)&&!core.includes(letter));
  if(introduced)break;
  translatedParts.push((part.match(/^\s*/)?.[0]||'')+value+(part.match(/\s*$/)?.[0]||''));
 }
 if(translatedParts.length===parts.length)return translatedParts.join('');
 throw Error('Translation could not preserve a letter reference. Choose another translation method; existing slides are unchanged.');
}

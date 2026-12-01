import type {Language,TranslateText} from './languages';
import {directionTranslationParts} from './directionText';

const digitSets=['0123456789','०१२३४५६७८९','٠١٢٣٤٥٦٧٨٩','۰۱۲۳۴۵۶۷۸۹'];
const digit=(n:string)=>'['+digitSets.map(set=>set[Number(n)]).join('')+']';
const digits=(text:string)=>text.replace(/[०-९٠-٩۰-۹]/g,c=>String(digitSets.find(set=>set.includes(c))!.indexOf(c)));
const separator='[\\s\\u200b-\\u200d_–—-]*';
const letterNames:Record<string,string[]>={A:['ए','ऐ'],B:['बी'],C:['सी'],D:['डी'],E:['ई'],F:['एफ़','एफ'],G:['जी'],H:['एच'],I:['आई'],J:['जे'],K:['के'],L:['एल'],M:['एम'],N:['एन'],O:['ओ'],P:['पी'],Q:['क्यू'],R:['आर'],S:['एस'],T:['टी'],U:['यू'],V:['वी'],W:['डब्ल्यू','डबल यू'],X:['एक्स'],Y:['वाय','वाई'],Z:['ज़ेड','जेड','ज़ी']};
const articleNoun=/^\s+(?:person|man|woman|number|word|sentence|student|teacher|train|car|book|triangle|circle|square|bag|box|machine|shop|certain|few|total|pair|group|set|table|floor|row|column|minimum|maximum)\b/i;
function isReference(token:string,source:string,offset:number,language:Language){
 const before=source.slice(0,offset),after=source.slice(offset+token.length);
 if(token.length>3)return /["'“‘]$/.test(before)&&/^["'”’]/.test(after);
 if(language==='en'){
  const labelled=/(?:flat|floor|option|column|statement|letter|person|named|called|variable)\s*$/i.test(before);
  if(token==='A'&&!labelled&&articleNoun.test(after))return false;
  // I is also a person's name / Roman numeral in reasoning questions. Only
  // an English first-person construction is a pronoun, never a Hindi reference.
  if(token==='I'&&!labelled&&/^(?:['’](?:m|ve|ll|d)\b|\s+(?:am|was|have|had|will|would|shall|should|can|could|do|did|think|believe|know|want|need|like|love|live|sit|stand|go|went)\b)/i.test(after))return false;
 }
 return true;
}
function references(source:string,language:Language){
 return [...source.matchAll(/(?<![\p{L}\p{N}])([A-Z]+)(?![\p{L}\p{N}])/gu)].filter(m=>isReference(m[0],source,m.index!,language));
}
function restoreNatural(text:string,values:string[],source:string,to:Language){
 const replacements:{start:number;end:number;letter:string}[]=[];
 for(const letter of new Set(values)){
  // Hindi के is grammar as well as the spoken name of K; never guess that one.
  const aliases=[letter,...(to==='hi'&&letter!=='K'?letterNames[letter]||[]:[])],pattern='(?<![\\p{L}\\p{N}])(?:'+aliases.join('|')+')(?![\\p{L}\\p{N}])';
  const matches=[...text.matchAll(new RegExp(pattern,'gu'))].filter(m=>m[0]!==letter||isReference(letter,text,m.index!,to));
  if(matches.length!==values.filter(v=>v===letter).length)return;
  if(to==='hi'&&aliases.slice(1).some(alias=>new RegExp('(?<![\\p{L}\\p{N}])'+alias+'(?![\\p{L}\\p{N}])','u').test(source)))return;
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
 const refs=references(text,from),values=refs.map(m=>m[0]);
 // Pure labels, letter combinations and inequalities need no translation at all.
 const prose=refs.reduceRight((s,m)=>s.slice(0,m.index!)+s.slice(m.index!+m[0].length),text);
 if(values.length&&!/[\p{L}]/u.test(prose))return text;
 const masked=refs.reduceRight((s,m,i)=>s.slice(0,m.index!)+`ZXQREF${i}QXZ`+s.slice(m.index!+m[0].length),text);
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
 const literal=restoreNatural(natural,values,text,to);if(literal!==undefined)return literal;
 // Retry complete sentences, never isolated prose fragments: fragments can turn
 // Hindi grammatical words (के) into K and break the meaning of a relation.
 const sentences=text.split(/((?<=[।!?])\s+|(?<=[a-z\u0900-\u097f]\.)\s+)/u);
 if(sentences.filter(part=>part.trim()).length>1){
  const output:string[]=[];
  for(const part of sentences){signal?.throwIfAborted();output.push(part.trim()?await translateReferenceText(part,from,to,translate,signal):part);}
  return output.join('');
 }
 throw Error('Translation could not preserve a letter reference. Choose another translation method; existing slides are unchanged.');
}

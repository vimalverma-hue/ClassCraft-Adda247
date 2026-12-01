import {separateDirectionText} from './directionText';
export type TranslationRow={hi:string;en:string};
/** Align whole translation units. Unequal segmentation stays together, never guessed by word count. */
export function translationRows(hi:string,en:string,sentences=false):TranslationRow[]{
 hi=separateDirectionText(hi);en=separateDirectionText(en);
 const blocks=(text:string)=>text.trim().split(/\n\s*\n/).map(v=>v.trim()).filter(Boolean),a=blocks(hi),b=blocks(en);
 if(a.length>1&&a.length===b.length)return a.map((hi,i)=>({hi,en:b[i]}));
 const lines=(text:string)=>text.trim().split(/\n+/).map(v=>v.trim()).filter(Boolean),al=lines(hi),bl=lines(en);
 if(al.length>1&&al.length===bl.length&&[...al,...bl].every(v=>/[.!?।:：]\s*$/.test(v)))return al.map((hi,i)=>({hi,en:bl[i]}));
 if(sentences&&typeof Intl.Segmenter!=='undefined'){
  const sentences=(text:string,locale:string)=>[...new Intl.Segmenter(locale,{granularity:'sentence'}).segment(text)].map(v=>v.segment.trim()).filter(Boolean),ah=sentences(hi,'hi'),be=sentences(en,'en');
  if(ah.length>1&&ah.length===be.length)return ah.map((hi,i)=>({hi,en:be[i]}));
 }
 return[{hi:hi.trim(),en:en.trim()}];
}

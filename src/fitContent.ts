import {translationRows} from './translationRows';

/** Find the largest original-text prefix that fits, without changing source characters. */
export function fittingPrefix(text:string,fits:(value:string)=>boolean):number{
 if(fits(text))return text.length;
 const ends=[...text.matchAll(/\S+\s*|\s+/g)].map(m=>m.index!+m[0].length);let low=0,high=ends.length;
 while(low<high){const mid=Math.ceil((low+high)/2);if(fits(text.slice(0,ends[mid-1])))low=mid;else high=mid-1;}
 if(low)return ends[low-1];
 // Preserve grapheme clusters if a single very long word needs a continuation.
 const chars=[...new Intl.Segmenter('hi',{granularity:'grapheme'}).segment(text)].map(v=>v.index+v.segment.length);low=0;high=chars.length;
 while(low<high){const mid=Math.ceil((low+high)/2);if(fits(text.slice(0,chars[mid-1])))low=mid;else high=mid-1;}
 return low?chars[low-1]:0;
}
export function splitFittingText(text:string,fits:(value:string,page:number)=>boolean){const parts:string[]=[];let remaining=text;while(remaining){const end=fittingPrefix(remaining,value=>fits(value,parts.length));if(!end)throw Error('Leave more space around the image or reduce its size.');parts.push(remaining.slice(0,end));remaining=remaining.slice(end);}return parts;}
/** A long translation pair may continue; the next pair waits for both languages. */
export function splitAlignedPair(hi:string,en:string,fits:(hi:string,en:string,page:number)=>boolean){
 const pages:{hi:string;en:string}[]=[];let pending={hi:'',en:''};
 const flush=()=>{if(pending.hi||pending.en)pages.push(pending);pending={hi:'',en:''};};
 const append=(a:string,b:string)=>({hi:[pending.hi,a].filter(Boolean).join('\n\n'),en:[pending.en,b].filter(Boolean).join('\n\n')});
 for(const row of translationRows(hi,en)){
  const next=append(row.hi,row.en);if(fits(next.hi,next.en,pages.length)){pending=next;continue;}flush();
  let a=row.hi,b=row.en;
  while(a||b){
   if(fits(a,b,pages.length)){pending={hi:a,en:b};break;}
   const ae=[...a.matchAll(/\S+\s*|\s+/g)].map(m=>m.index!+m[0].length),be=[...b.matchAll(/\S+\s*|\s+/g)].map(m=>m.index!+m[0].length),steps=Math.max(ae.length,be.length);
   const cut=(ends:number[],n:number)=>ends.length?ends[Math.max(0,Math.min(ends.length-1,Math.ceil(n*ends.length/steps)-1))]:0;
   let low=0,high=steps;while(low<high){const mid=Math.ceil((low+high)/2);if(fits(a.slice(0,cut(ae,mid)),b.slice(0,cut(be,mid)),pages.length))low=mid;else high=mid-1;}
   if(!low)throw Error('Leave more space around the image or reduce its size.');
   const ac=cut(ae,low),bc=cut(be,low);pages.push({hi:a.slice(0,ac).trim(),en:b.slice(0,bc).trim()});a=a.slice(ac);b=b.slice(bc);
  }
 }flush();return pages;
}

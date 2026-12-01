import type {Project,Slide,Element} from './model';
import {contentGeometry,wrap} from './parser';
import {bilingualPair} from './questionOrder';
import {flowAroundImages} from './imageTextFlow';
import {languageDivider,LANGUAGE_COLUMN_GAP} from './contentPlacement';
import {languageFontFields,hasLanguageFonts} from './languageFonts';
import {readableColour} from './colourContrast';
import {contentUnits,contentPairAll} from './bilingualContent';

type Unit={text:string;heading:boolean;bullet:boolean};
export const asIsPair=contentPairAll;
/** Formatting only: the source and every answer/explanation remain stored verbatim. */
function units(text:string):Unit[]{
 const groups=text.trim().split(/\n\s*\n|\n(?=\s*(?:#{1,6}\s|\*\*[^\n]+\*\*\s*$|[-*•▪◦]\s))/m).filter(v=>v.trim());
 return groups.map(raw=>{const value=raw.trim(),heading=/^(?:#{1,6}\s+|\*\*[^\n]+\*\*$)/.test(value)||(!value.includes('\n')&&value.length<90&&(/[:：]$/.test(value)||(/^[A-Za-z\u0900-\u097f]/.test(value)&&value.split(/\s+/).length<=6&&!/[.!?।॥]$/.test(value)&&!/^(?:Input|Step|Answer|Ans|Explanation|Q\d)\b/i.test(value)))),explicit=/^[-*•▪◦]\s+/.test(value),labelled=/^(?:Q\.?\s*\d|\d+[.)]|[A-Ea-e][.)]|\([A-Ea-e]\)|Input:|Step\b|Answer:|Ans\b|Explanation:|Directions?\b|दिशा|निर्देश)/i.test(value),bullet=!heading&&(explicit||(!labelled&&!value.includes('\t')&&!/^\$|^---+$/.test(value)));
  // Bold pasted prose is still body text; only short bold titles use heading size.
  const proseBold=/^\*\*[^\n]+\*\*$/.test(value)&&(value.length>94||value.split(/\s+/).length>10||/[.!?।॥]\*\*$/.test(value));
  return{text:(heading?value.replace(/^#{1,6}\s+|^\*\*|\*\*$/g,''):explicit?value.replace(/^[-*•▪◦]\s+/,''):value).replace(/\*\*(.*?)\*\*/g,'$1'),heading:heading&&!proseBold,bullet:bullet||proseBold};
 });
}
export function asIsLayout(p:Project,s:Slide){
 const st={...p.style,...s.style},t={...p.theme,...s.theme},g=contentGeometry(p,s),raw=s.edits.body??s.text,blocks=contentUnits(raw),side=st.contentPlacement==='side-by-side'&&(blocks.some(v=>!!bilingualPair(v))||s.pairedColumns),first=st.questionLanguageOrder==='en-first'?'en':'hi',color=st.color||t.textColor,bg=t.mode==='original'?(t.variant==='dark'?'#191b1c':'#ffffff'):t.background,bold=st.bold||(!hasLanguageFonts(st)&&['Kokila','Mangal','Aptos'].includes(st.font)),elements:Element[]=[];let y=g.y,index=0;
 for(const [contentIndex,value] of blocks.entries()){
  const pair=bilingualPair(value),block=pair||(/[\u0900-\u097f]/.test(value)?{hi:value,en:''}:{hi:'',en:value});
  let columns=side?[units(block[first]),units(block[first==='hi'?'en':'hi'])]:[units(pair&&st.questionLanguageOrder&&st.questionLanguageOrder!=='original'?[block[first],block[first==='hi'?'en':'hi']].join('\n'):value)];
  if(side&&columns[0].length!==columns[1].length)columns=columns.map(list=>list.length?[{text:list.map(u=>u.text).join('\n'),heading:false,bullet:true}]:[]);
  for(let row=0;row<Math.max(...columns.map(c=>c.length));row++){
   let bottom=y;for(const [col,list] of columns.entries()){const unit=list[row];if(!unit)continue;const size=unit.heading?st.titleSize:st.size,w=side?(g.w-LANGUAGE_COLUMN_GAP)/2:g.w,x=g.x+(side?col*(w+LANGUAGE_COLUMN_GAP):0),lineHeight=Math.max(1.2,st.lineHeight),value=(unit.bullet?'• ':'')+unit.text,lines=wrap(value,w,size,st.font,unit.heading||bold,st),h=lines.length*size*2*lineHeight;
    elements.push({id:index?'body-part-'+index:'body',contentIndex,kind:'text',text:value,lines,x,y,w,h,size,font:st.font,...languageFontFields(st),bold:unit.heading||bold,color:unit.heading&&st.headingColor?readableColour(st.headingColor,bg):color,lineHeight,align:st.align,editable:true,editId:'body',editText:raw,...(unit.bullet&&(st.bulletColor||st.labelColor)?{runs:[{text:'• ',color:readableColour(st.bulletColor||st.labelColor!,bg)},{text:unit.text}]}:{})});index++;bottom=Math.max(bottom,y+h);
   }y=bottom+Math.min(12,Math.max(6,st.paragraphGap));
  }
 }
 if(side)elements.push(languageDivider(g.x,g.y,g.w,g.h,t.variant==='dark'));
 const flowed=flowAroundImages(elements,s);return{elements:flowed,warnings:flowed.some(e=>e.kind==='text'&&e.y+e.h>g.y+g.h+1)?['Content exceeds available height.']:[]};
}

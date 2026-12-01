import {translationRows} from './translationRows';
import {contentPairAll} from './bilingualContent';
import type {Element,Project,Slide} from './model';
import {contentGeometry,optionLine,wrap} from './parser';
import {questionPrefix} from './labelColour';
import {languageFontFields,hasLanguageFonts} from './languageFonts';
import {normalizeProse} from './proseText';
export const LANGUAGE_COLUMN_GAP=64;
export function languageDivider(x:number,y:number,w:number,h:number,dark:boolean):Element{return{id:'language-divider',kind:'rect',x:x+w/2-1,y,w:2,h,fill:dark?'#a4b6bc':'#65767e',opacity:.7};}
export function contentPair(text:string,id:string){
 const label=id==='question'?questionPrefix.exec(text)?.[0]:id.startsWith('option-')?optionLine.exec(text)?.[0]:undefined;
 const prefix=label?.trim()||'',body=text.slice(label?.length||0).trim(),pair=contentPairAll(body);
 return pair?{hi:(prefix?prefix+' ':'')+pair.hi,en:(prefix?prefix+' ':'')+pair.en}:undefined;
}
/** Paragraph placement never overrides the normal question/option layout. */
export function sideBySideContent(p:Project,s:Slide):Element[]|undefined{
 const st={...p.style,...s.style};if(st.contentPlacement!=='side-by-side'||s.kind!=='teaching'||s.theory||s.layout==='mcq'||s.mcqFlow||s.layout==='table'||s.layout==='blank')return;
 const raw=s.edits.body??(s.text||s.blocks.map(b=>b.text).join('\n'));
 const fields=[{id:'body',text:raw,size:st.size}];
 if(!s.pairedColumns&&!fields.some(f=>contentPair(f.text,f.id))&&!(s.passageFlow?.context.languages?.hi&&s.passageFlow?.context.languages?.en))return;
 const g=contentGeometry(p,s),t={...p.theme,...s.theme},w=(g.w-LANGUAGE_COLUMN_GAP)/2,first=st.questionLanguageOrder==='en-first'?'en':'hi',bold=st.bold||(!hasLanguageFonts(st)&&['Kokila','Mangal','Aptos'].includes(st.font)),elements:Element[]=[];let y=g.y;
 for(const field of fields){
  const pair=contentPair(field.text,field.id);const rows=pair&&['body','passage'].includes(field.id)?translationRows(pair.hi,pair.en):[pair];
  for(const [rowIndex,row] of rows.entries()){
  const language=/[\u0900-\u097f]/.test(field.text)?'hi':'en',values=row?[row[first],row[first==='hi'?'en':'hi']]:first===language?[field.text,'']:['',field.text];
  let height=0;
  values.forEach((text,index)=>{if(!text)return;const value=normalizeProse(text),lineHeight=field.id.startsWith('option-')?Math.max(1.2,st.lineHeight):st.lineHeight,lines=wrap(value,w,field.size,st.font,bold,st),h=lines.length*field.size*2*lineHeight;
   elements.push({id:field.id+(rowIndex?'-row-'+rowIndex:'')+(index?'-translation':''),kind:'text',text:value,lines,x:g.x+index*(w+LANGUAGE_COLUMN_GAP),y,w,h,size:field.size,font:st.font,...languageFontFields(st),bold,color:st.color||t.textColor,align:st.align,lineHeight,editable:true,editId:field.id,editText:field.text});height=Math.max(height,h);
  });
  y+=height+8;
  }
 }
 elements.push(languageDivider(g.x,g.y,g.w,g.h,t.variant==='dark'));return elements;
}

/** A repeated passage can keep its columns above a full-width MCQ. */
export function sideBySidePassage(p:Project,s:Slide):Element[]|undefined{
 if(!s.mcqContext)return;
 const text=s.edits.passage??s.mcqContext.text;
 const elements=sideBySideContent(p,{...s,layout:'steps',mcqContext:undefined,mcqFlow:undefined,theory:undefined,text,edits:{body:text}});
 if(!elements)return;
 const bottom=Math.max(...elements.filter(e=>e.kind==='text').map(e=>e.y+e.h));
 return elements.map(e=>e.id==='language-divider'?{...e,h:Math.max(0,bottom-e.y)}:{...e,id:e.id.replace(/^body/,'passage'),editId:'passage',editText:text});
}

import {bilingualPair} from './questionOrder';
import type {Element} from './model';
import type {LanguageFonts} from './languageFonts';
import {measure,wrap} from './parser';
import {questionPrefix} from './labelColour';

/** Reserve the question label's width for every wrapped/translated line. */
export function questionLines(text:string,width:number,size:number,font:string,bold=false,fonts:LanguageFonts={},align='left'){
 const prefix=questionPrefix.exec(text)?.[0].trimEnd();
 if(!prefix||!['left','justify'].includes(align)||!bilingualPair(text.slice(prefix.length).trimStart()))return{lines:wrap(text,width,size,font,bold,fonts),questionInset:undefined};
 const label=prefix+' ',questionInset=measure(label,size,font,bold,fonts);
 const body=text.slice(prefix.length).trimStart().replace(/^[\t \u00a0]+/gm,'');
 const lines=wrap(body,Math.max(1,width-questionInset),size,font,bold,fonts);
 lines[0]=label+(lines[0]||'');return{lines,questionInset};
}
export const questionLineInset=(e:Element,line:number)=>line?e.questionInset||0:0;

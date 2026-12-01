import {hasLanguageFonts} from './languageFonts';
import {EMOJI_FONT} from './emoji';
import {highlightedRuns} from './textHighlight';
import type {Element} from './model';
import {paragraphRunLines} from './paragraphLayout';
type Run={text:string;options?:{bold?:boolean;highlight?:string;fontFace?:string;color?:string;charSpacing?:number;breakLine?:boolean}};
/** Match the browser's Noto Latin fallback in native Office text runs. */
export function nativeText(e:Element,backgroundHighlights=false):Run[]{
 const runs:Run[]=highlightedRuns(e).map(run=>{const options={...(run.font?{fontFace:run.font}:{}),...(run.bold===undefined?{}:{bold:run.bold}),...(run.color?{color:run.color.replace('#','')}:{}),...(run.highlight&&!backgroundHighlights?{highlight:run.highlight.replace('#','')}:{})};return{text:run.text,...(Object.keys(options).length?{options}:{})};});
 const fonts=hasLanguageFonts(e)||e.font!=='Noto Sans Devanagari'?runs:runs.flatMap(r=>r.options?.fontFace===EMOJI_FONT?[r]:r.text.split(/([\u0900-\u097f\u1cd0-\u1cff\ua8e0-\ua8ff]+)/g).filter(Boolean).map(text=>({text,options:{...r.options,fontFace:/[\u0900-\u097f\u1cd0-\u1cff\ua8e0-\ua8ff]/.test(text)?e.font:'Noto Sans'}})));
 if(!e.justifiedLines?.some(Boolean)&&!e.questionInset)return fonts;
 // Office does not consistently justify explicit soft breaks. Expand only the
 // spaces using the preview's measurements, keeping one editable text box.
 const result:Run[]=[],spacing=paragraphRunLines(e).map(line=>line.spacing);let line=0;
 for(const run of fonts)for(const part of run.text.split(/(\n)/)){
  if(part==='\n'){if(result.length&&!result.at(-1)!.options?.breakLine)result[result.length-1]={...result.at(-1)!,options:{...result.at(-1)!.options,breakLine:true}};else result.push({text:'',options:{breakLine:true}});line++;}
  else if(part){for(const value of spacing[line]?part.split(/( +)/).filter(Boolean):[part])result.push({text:value,options:{...run.options,...(spacing[line]&&/^ +$/.test(value)?{charSpacing:spacing[line]/2}:{})}});}
 }
 return result;
}

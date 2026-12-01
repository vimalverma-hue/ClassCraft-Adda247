import {flowMCQContent} from './mcqFlow';
import {answerColour} from './answers';
import {blankSlide,type Project,type Slide,type TemplateSet} from './model';
import {extractMCQs} from './mcq';
import {resolveSlide} from './layout';
import {createPassageGroup} from './passageFlow';
import {questionPrefix} from './labelColour';

export function fitMCQSlide(p:Project,s:Slide,templates:TemplateSet):Slide{
 const original={...p.style,...s.style},bodyFloor=Math.min(20,original.size),optionFloor=Math.min(20,original.optionSize);let next={...s};
 for(let step=0;step<=Math.max(original.size-bodyFloor,original.optionSize-optionFloor);step++){
  next={...s,style:{...s.style,size:Math.max(bodyFloor,original.size-step),optionSize:Math.max(optionFloor,original.optionSize-step)}};
  if(!resolveSlide(p,next,templates,0).warnings.some(w=>/overflows|exceed/.test(w)))break;
 }
 return next;
}
export function createMCQDeck(p:Project,templates:TemplateSet,seed?:Slide,withParagraphs?:boolean){
 const analysis=extractMCQs(p.source);
 if(!analysis.questions.length)throw Error('No complete MCQs found. Paste a question followed by at least two labelled options, such as A) and B). Your current deck is unchanged.');
 const seen=new Set<string>(),reserved=new Set(analysis.questions.flatMap(q=>q.number?[Number(q.number)]:[]));let nextNumber=1;
 const slides=analysis.questions.flatMap(q=>{
  let number=q.number;
  if(!number){while(reserved.has(nextNumber))nextNumber++;number=String(nextNumber);reserved.add(nextNumber);}
  nextNumber=Number(number)+1;
  const question=/^\s*Q(?:uestion)?\.?\s*\d/i.test(q.question)?q.question:'Q.'+number+' '+q.question.replace(questionPrefix,'').trimStart();
  q={...q,question,text:question+'\n'+q.options.map(o=>o.label+' '+o.text).join('\n')};
  const s:Slide={...blankSlide(seed&&[2,3,4,5].includes(seed.templateIndex)?seed.templateIndex:p.theme.templateIndex),layout:'mcq',mcqOnly:true,name:q.question.replace(/\s+/g,' ').slice(0,65),text:q.text,blocks:[{id:q.id,kind:'question',text:q.text,answer:q.answerText,group:0}],sourceIds:[q.id],notes:'',correctOption:q.correctOption,answerReveal:q.correctOption!==undefined,answerOrigin:q.correctOption!==undefined?'source':undefined,answerWarning:q.answerWarning,answerColor:answerColour(seed?.answerColor),style:{...seed?.style,...p.sourceStyle},theme:seed?.theme?{...seed.theme}:undefined,optionsMode:seed?.optionsMode||'auto',reserve:seed?.reserve||'none',reserveWidth:seed?.reserveWidth??440,workSpace:seed?.workSpace??0};
  const fitted=fitMCQSlide(p,s,templates);
  if(!q.context||withParagraphs===false)return[fitted];
  if(p.mcqPassageMode!=='before')return createPassageGroup(p,fitted,q.context,'repeat',templates);
  if(seen.has(q.context.id))return[fitted];
  seen.add(q.context.id);return createPassageGroup(p,fitted,q.context,'before',templates);
 });
 return{project:flowMCQContent({...p,sourceStyle:undefined,contentMode:withParagraphs===true?'mcq-paragraphs' as const:'mcq-only' as const,answerMode:'questions' as const,slides},templates),analysis};
}

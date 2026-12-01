import type {Project,Slide,TemplateSet} from './model';
import {autoFitText} from './autoFitText';
import {autoFlowTheory} from './theoryFlow';
import {autoFlowAsIs} from './asIsContent';
import {flowMCQContent} from './mcqFlow';
import {onlyPaintChanges} from './paintChanges';
const keys=(s:Slide)=>[s.theoryFlow?.id,s.asIsFlow?.id,s.mcqFlow?.id,s.passageFlow?.groupId,s.theoryLanguages?.groupId].filter(Boolean) as string[];
const flow=(p:Project,t:TemplateSet|null,old:Project)=>autoFlowTheory(autoFlowAsIs(t?flowMCQContent(autoFitText(p,t,old),t):p));
/** Repack whole related flows, while unrelated slides keep their geometry and identity. */
export function reflowChanges(p:Project,old:Project,t:TemplateSet|null):Project{
 if(onlyPaintChanges(p,old))return p;
 if(p.style!==old.style||p.theme!==old.theme||p.assets!==old.assets||p.fonts!==old.fonts||p.id!==old.id)return flow(p,t,old);
 const previous=new Set(old.slides),affected=new Set(p.slides.filter(s=>!previous.has(s))),groups=new Set([...affected].flatMap(keys));
 let expanded=true;while(expanded){expanded=false;for(const s of p.slides)if(!affected.has(s)&&keys(s).some(id=>groups.has(id))){affected.add(s);keys(s).forEach(id=>groups.add(id));expanded=true;}}
 if(!affected.size)return p;
 const slides:Slide[]=[];for(let i=0;i<p.slides.length;){if(!affected.has(p.slides[i])){slides.push(p.slides[i++]);continue;}const segment:Slide[]=[];while(i<p.slides.length&&affected.has(p.slides[i]))segment.push(p.slides[i++]);slides.push(...flow({...p,slides:segment},t,old).slides);}
 return{...p,slides};
}

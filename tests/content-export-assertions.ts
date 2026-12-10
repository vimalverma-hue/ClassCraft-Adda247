import {expect} from 'vitest';
import type {Element as SlideElement} from '../src/model';
import {paragraphRunLines} from '../src/paragraphLayout';
import {measure} from '../src/parser';
export function readContentFragments(doc:Document){
 const shapes=[...doc.getElementsByTagNameNS('*','sp')].filter(s=>s.getElementsByTagNameNS('*','cNvPr')[0]?.getAttribute('name')?.match(/^ClassSlide Content(?: slide-content-(?:left|right))?$/));expect(shapes.length).toBeGreaterThan(0);
 return shapes.flatMap(shape=>{
 const off=shape.getElementsByTagNameNS('*','off')[0],originX=Number(off.getAttribute('x'))/6350;
 let y=Number(off.getAttribute('y'))/6350;
 const result:{x:number;y:number;text:string;fonts:string[];sizes:number[];colours:string[]}[]=[];
 for(const paragraph of shape.getElementsByTagNameNS('*','p')){
  const props=paragraph.getElementsByTagNameNS('*','pPr')[0],tabs=[...props.getElementsByTagNameNS('*','tab')].map(t=>Number(t.getAttribute('pos'))/6350),parts=[{x:originX+Number(props.getAttribute('marL'))/6350,y,text:'',fonts:[] as string[],sizes:[] as number[],colours:[] as string[]}];
  for(const run of paragraph.getElementsByTagNameNS('*','r')){
   const text=run.getElementsByTagNameNS('*','t')[0]?.textContent||'';
   if(text==='\t'){parts.push({x:originX+tabs[parts.length-1],y,text:'',fonts:[],sizes:[],colours:[]});continue;}
   const part=parts.at(-1)!;part.text+=text;part.fonts.push(run.getElementsByTagNameNS('*','latin')[0]?.getAttribute('typeface')||'');part.sizes.push(Number(run.getElementsByTagNameNS('*','rPr')[0]?.getAttribute('sz'))/100);part.colours.push(run.getElementsByTagNameNS('*','srgbClr')[0]?.getAttribute('val')?.toLowerCase()||'');
  }
  result.push(...parts);y+=Number(props.getElementsByTagNameNS('*','lnSpc')[0].getElementsByTagNameNS('*','spcPts')[0].getAttribute('val'))/50+Number(props.getElementsByTagNameNS('*','spcAft')[0]?.getElementsByTagNameNS('*','spcPts')[0]?.getAttribute('val')||0)/50;
 }
 return result;});
}
export function expectContentElement(doc:Document,e:SlideElement){
 const actual=readContentFragments(doc);
 for(const [i,line] of paragraphRunLines(e).entries()){
  const text=line.runs.map(r=>r.text).join(''),width=line.runs.reduce((sum,r)=>sum+measure(r.text,e.size||26,r.font||e.font||'Noto Sans Devanagari',r.bold??e.bold),0),x=e.x+(i?e.questionInset||0:0)+(e.align==='right'?e.w-width:e.align==='center'?(e.w-width)/2:0),y=e.y+i*(e.size||26)*2*(e.lineHeight||1.35);
  const fragment=actual.find(part=>Math.abs(part.x-x)<.1&&Math.abs(part.y-y)<.1&&part.text===text);expect(fragment,`${e.id}, line ${i}: ${text}`).toBeTruthy();
  for(const size of fragment!.sizes)expect(size).toBeCloseTo(e.size||26,2);
  for(const run of line.runs){if(run.font)expect(fragment!.fonts).toContain(run.font);if(run.color)expect(fragment!.colours).toContain(run.color.replace('#','').toLowerCase());}
 }
}

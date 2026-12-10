import {contentTextGroups,contentTextBox,isContentText,transformContent,readContentEdits,type ContentEdit} from './contentTextBox';
import {useCanvasTextPlacement,type TextPlacementChange} from './CanvasTextPlacement';
import {paragraphRunLines} from './paragraphLayout';
import {EmojiText} from './EmojiText';
import {fontStack} from './emoji';
import {inlineEditingValue} from './inlineEditing';
import {layerId} from './layerOrder';
import {CanvasTextBox,type TextBoxChange} from './CanvasTextBox';
import {SlideImage} from './SlideImage';
import type {ImagePlacement} from './model';
import {KeywordMark} from './KeywordMark';
import {AnalogTimer} from './AnalogTimer';
import {CanvasTimer} from './CanvasTimer';
import type {SlideTimer} from './timers';
import {highlightedRuns,editingTextRuns} from './textHighlight';
﻿import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import katex from 'katex';
import type {Element,ResolvedSlide} from './model';
function RenderElement({e:sourceElement,grouped=false,groupEditing=false,onEdit,onSelect,onInlineEdit,selected,locked,editable,timersInteractive,timerStarted,timerPaused,scale,onTimerMove,onImageChange,onImageDelete,onTextBoxChange,onTextPlacementChange}:{e:Element;grouped?:boolean;groupEditing?:boolean;onEdit?:(id:string,text:string)=>void;onSelect?:(id:string)=>void;onInlineEdit?:(e:Element,text:string)=>void;selected?:boolean;locked?:boolean;editable?:boolean;timersInteractive?:boolean;timerStarted?:boolean;timerPaused?:boolean;scale:number;onTimerMove?:(timer:SlideTimer)=>void;onImageChange?:(id:string,image:ImagePlacement)=>void;onImageDelete?:(id:string)=>void;onTextPlacementChange?:TextPlacementChange;onTextBoxChange?:TextBoxChange}){
 const ref=useRef<HTMLDivElement>(null),editPoint=useRef<{x:number;y:number}|undefined>(undefined);const [ownEditing,setEditing]=useState(false);const editing=groupEditing||ownEditing;
 const beginEditing=(point?:{x:number;y:number})=>{if(!editing){editPoint.current=point;setEditing(true);}};
 useLayoutEffect(()=>{
  if(ownEditing){const point=editPoint.current;
   const el=ref.current;if(!el)return;el.focus();
   const doc=document as Document&{caretPositionFromPoint?:(x:number,y:number)=>{offsetNode:Node;offset:number}|null;caretRangeFromPoint?:(x:number,y:number)=>Range|null};
   let range:Range|null=null;
   if(point){const caret=doc.caretPositionFromPoint?.(point.x,point.y);if(caret&&el.contains(caret.offsetNode)){range=document.createRange();range.setStart(caret.offsetNode,caret.offset);range.collapse(true);}else range=doc.caretRangeFromPoint?.(point.x,point.y)||null;}
   if(!range||!el.contains(range.startContainer)){range=document.createRange();range.selectNodeContents(el);range.collapse(false);}
   const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range);
  }
 },[ownEditing]);
 const placement=useCanvasTextPlacement(sourceElement,scale,!!(!grouped&&editable&&selected&&!locked),onTextPlacementChange,()=>{ref.current?.blur();setEditing(false);onSelect?.(sourceElement.id);});const e=placement.element;
 const common:React.CSSProperties={position:'absolute',left:e.x,top:e.y,width:e.w,height:e.h,opacity:e.opacity??1};
 if(e.kind==='timer'&&e.timer&&editable&&onTimerMove)return <CanvasTimer timer={e.timer} scale={scale} onMove={onTimerMove}/>;
 if(e.kind==='timer'&&e.timer)return <AnalogTimer timer={e.timer} interactive={timersInteractive} started={timerStarted} paused={timerPaused}/>;
 if(e.textBox)return <CanvasTextBox element={e} scale={scale} editable={editable&&!locked} selected={selected} onSelect={()=>onSelect?.(e.id)} onChange={onTextBoxChange}/>;
 if(e.kind==='rect')return <div style={{...common,background:e.fill}}/>;
 if(e.kind==='image'&&e.imageSize)return <SlideImage element={e} scale={scale} editable={editable&&!locked} selected={selected} onSelect={()=>onSelect?.(e.id)} onChange={onImageChange&&!e.imageFixed?image=>onImageChange(e.id,image):undefined} onDelete={onImageDelete?()=>onImageDelete(e.id):undefined}/>;
 if(e.kind==='image')return e.src?<img draggable={false} alt="" src={e.src} style={{...common,objectFit:e.fit==='fill'?'fill':e.fit||'contain',objectPosition:e.objectPosition||'center'}}/>:null;
 if(e.kind==='table'){const cols=e.columnWidths?.length||Math.max(...(e.rows||[]).map(r=>r.length));return <table style={{...common,borderCollapse:'collapse',tableLayout:'fixed',fontFamily:fontStack(e.font||'Noto Sans Devanagari'),fontSize:(e.size||26)*2,fontWeight:e.bold?700:400,color:e.color,lineHeight:e.lineHeight}}><colgroup>{Array.from({length:cols},(_,i)=><col key={i} style={{width:e.columnWidths?.[i]||e.w/cols}}/>)}</colgroup><tbody>{e.rows?.map((row,i)=><tr key={i} style={{height:e.rowHeights?.[i],background:i===0?e.fill:'transparent',color:i===0?'white':e.color}}>{Array.from({length:cols},(_,j)=><td key={j} style={{border:'2px solid #a5a5a5',padding:0,position:'relative',verticalAlign:'top',whiteSpace:'pre',fontWeight:i===0||e.bold?700:400}}><div style={{position:'absolute',left:15,right:15,top:13,height:Math.max(0,(e.rowHeights?.[i]||0)-28)}}>{highlightedRuns({...e,id:e.id+'-'+i+'-'+j,text:row[j]||'',lines:e.cellLines?.[i]?.[j],bold:i===0||!!e.bold,color:i===0?'#ffffff':e.color,highlight:undefined}).map((run,k)=><span key={k} style={{fontFamily:run.font?fontStack(run.font):undefined,fontWeight:run.bold===undefined?undefined:run.bold?700:400}}><EmojiText text={run.text}/></span>)}</div></td>)}</tr>)}</tbody></table>;}
 if(e.kind==='equation'){let html='';try{html=katex.renderToString(e.text||'',{throwOnError:true,trust:false,strict:'warn'});}catch{html='';}return <div style={{...common,fontSize:(e.size||26)*2,color:e.color}}>{html?<span dangerouslySetInnerHTML={{__html:html}}/>:<span>{e.text}</span>}</div>;}
 const editValue=inlineEditingValue(e);const canEdit=!grouped&&editable&&e.editable&&!locked;return <>{e.answerBox&&<div data-answer-background="true" style={{position:"absolute",left:e.answerBox.x,top:e.answerBox.y,width:e.answerBox.w,height:e.answerBox.h,background:e.fill,borderRadius:12,pointerEvents:"none"}}/>}<div ref={ref} data-element={e.id} data-highlight-selectable={editable&&!locked&&!e.id.startsWith('answer-reveal')?true:undefined} className={editable&&!grouped?`slide-text ${selected&&!placement.handles?'element-selected':''} ${locked?'element-locked':''}`:''} contentEditable={grouped?(locked?false:undefined):editing} suppressContentEditableWarning spellCheck={false} tabIndex={canEdit?0:undefined} role={canEdit?'textbox':undefined} aria-label={canEdit?'Edit '+(e.editId||e.id):undefined} aria-multiline={canEdit?true:undefined} title={canEdit?'Click to edit text':undefined} onClick={ev=>{if(editable&&!grouped){ev.stopPropagation();onSelect?.(e.id.startsWith('answer-reveal')?(e.editId||e.id):onInlineEdit?e.id:layerId(e));const selection=window.getSelection(),selectingHere=selection&&!selection.isCollapsed&&ref.current?.contains(selection.anchorNode)&&ref.current?.contains(selection.focusNode);if(canEdit&&!selectingHere)beginEditing({x:ev.clientX,y:ev.clientY});}}} onDoubleClick={ev=>{if(canEdit){beginEditing({x:ev.clientX,y:ev.clientY});}}} onBlur={()=>{if(ownEditing){const text=ref.current?.innerText??ref.current?.textContent??'';if(text!==editValue){if(onInlineEdit)onInlineEdit(e,text);else onEdit?.(e.editId||e.id,text);}setEditing(false);}}} onKeyDown={ev=>{if(grouped)return;ev.stopPropagation();if(canEdit&&!editing&&(ev.key==='Enter'||ev.key==='F2')){ev.preventDefault();beginEditing();}if(ev.key==='Escape')ref.current?.blur();}} style={{...common,padding:e.questionInset?'0 0 0 '+e.questionInset+'px':e.padding?.map(v=>v+'px').join(' '),textIndent:e.questionInset?-e.questionInset:undefined,boxSizing:e.padding||e.questionInset?'border-box':undefined,background:e.answerBox?undefined:e.fill,borderRadius:e.fill?12:undefined,color:e.color,fontSize:(e.size||26)*2,fontFamily:fontStack(e.font||'Noto Sans Devanagari'),fontWeight:e.bold?700:400,lineHeight:e.lineHeight||1.35,textAlign:e.align||'left',whiteSpace:e.id.startsWith('answer-reveal')?'pre':'pre-wrap',overflowWrap:'normal',overflow:editing?'auto':undefined,outline:editing&&!grouped&&!placement.handles?'3px solid var(--action-accent)':undefined,cursor:canEdit?'text':'default'}}>{editing?editingTextRuns({...e,editText:editValue,text:editValue}).map((run,i)=><span key={i} style={{fontFamily:run.font?fontStack(run.font):undefined,fontWeight:run.bold===undefined?undefined:run.bold?700:400,color:run.color}}>{run.text}</span>):(e.justifiedLines?paragraphRunLines(e).map(({runs,spacing},line)=><span key={line} data-paragraph-line={line} style={{display:'block',height:(e.size||26)*2*(e.lineHeight||1.35),whiteSpace:'pre',textAlign:'left',wordSpacing:spacing}}>{runs.map((r,i)=><span key={i} style={{fontFamily:r.font?fontStack(r.font):undefined,fontWeight:r.bold===undefined?undefined:r.bold?700:400,color:r.color}}>{r.highlight?<KeywordMark text={r.text} color={r.highlight} ink={r.color} font={r.font||e.font||'Noto Sans Devanagari'} size={e.size||26} bold={r.bold??e.bold??false}/>:<EmojiText text={r.text}/>}</span>)}</span>):highlightedRuns(e).map((r,i)=><span key={i} style={{fontFamily:r.font?fontStack(r.font):undefined,fontWeight:r.bold===undefined?undefined:r.bold?700:400,color:r.color}}>{r.highlight?<KeywordMark text={r.text} color={r.highlight} ink={r.color} font={r.font||e.font||'Noto Sans Devanagari'} size={e.size||26} bold={r.bold??e.bold??false}/>:<EmojiText text={r.text}/>}</span>))}</div>{placement.handles}</>;
}
function ContentText({slide,groupId,scale,editable,selected,lockedElements,onSelect,onContentEdit,onInlineEdit,onEdit,onTextPlacementChange}:{groupId:string;slide:ResolvedSlide;scale:number;editable:boolean;selected?:string;lockedElements:string[];onSelect?:(id:string)=>void;onContentEdit?:(changes:ContentEdit[])=>void;onInlineEdit?:(element:Element,text:string)=>void;onEdit?:(id:string,text:string)=>void;onTextPlacementChange?:TextPlacementChange}){
 const frame={...(groupId==='slide-content'?slide.contentFrame:undefined)||contentTextBox(slide.elements)!,id:groupId,textBounds:slide.elements.find(e=>e.textBounds)?.textBounds};
 const parts=slide.elements.filter(isContentText),root=useRef<HTMLDivElement>(null),[editing,setEditing]=useState(false),point=useRef<{x:number;y:number}|undefined>(undefined),[revision,setRevision]=useState(0);
 const selectedHere=selected===groupId||parts.some(e=>e.id===selected||(e.editId||e.id)===selected),locked=lockedElements.includes('slide-content')||parts.some(e=>lockedElements.includes(e.editId||e.id));
 const placement=useCanvasTextPlacement(frame,scale,editable&&selectedHere&&!locked,onTextPlacementChange,()=>root.current?.blur());
 const box=placement.element,visible=transformContent(parts,frame,box);
 useLayoutEffect(()=>{
  if(!editing||!root.current)return;const el=root.current;el.focus();const doc=document as Document&{caretRangeFromPoint?:(x:number,y:number)=>Range|null};
  let range=point.current?doc.caretRangeFromPoint?.(point.current.x,point.current.y):null;
  if(!range||!el.contains(range.startContainer)){range=document.createRange();range.selectNodeContents(el);range.collapse(false);}
  const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range);
 },[editing]);
 function save(){if(!editing||!root.current)return;const changes=readContentEdits(root.current,parts,frame,lockedElements);
  setRevision(value=>value+1);
  setEditing(false);if(changes.length){if(onContentEdit)onContentEdit(changes);else for(const {element,text} of changes){if(onInlineEdit)onInlineEdit(element,text);else onEdit?.(element.editId||element.id,text);}}
 }
 return <><div key={revision} ref={root} data-content-textbox="true" data-element={groupId} data-highlight-selectable={editable?true:undefined} role={editable?'textbox':undefined} aria-label={editable?'Edit slide content':undefined} aria-multiline={editable?true:undefined} tabIndex={editable?0:undefined} contentEditable={editing} suppressContentEditableWarning spellCheck={false}
  style={{position:'absolute',left:box.x,top:box.y,width:box.w,height:box.h,outline:selectedHere&&!placement.handles?'2px solid var(--action-accent)':undefined,cursor:editable?'text':'default'}}
  onClick={ev=>{ev.stopPropagation();const target=(ev.target as HTMLElement).closest<HTMLElement>('[data-element]'),e=parts.find(e=>e.id===target?.dataset.element);onSelect?.(e?.id||parts[0].id);const selection=window.getSelection();if(editable&&!locked&&!editing&&(!selection||selection.isCollapsed||!root.current?.contains(selection.anchorNode))){point.current={x:ev.clientX,y:ev.clientY};setEditing(true);}}}
  onDoubleClick={()=>{if(editable&&!locked)setEditing(true);}}
  onBlur={ev=>{if(!ev.currentTarget.contains(ev.relatedTarget as Node|null))save();}}
  onKeyDown={ev=>{ev.stopPropagation();if(ev.key==='Escape')root.current?.blur();if(!editing&&(ev.key==='Enter'||ev.key==='F2')){ev.preventDefault();setEditing(true);}}}>
   {visible.map(e=><RenderElement key={e.id} e={{...e,x:e.x-box.x,y:e.y-box.y}} grouped groupEditing={editing&&!!e.editable&&!lockedElements.includes(e.editId||e.id)} locked={lockedElements.includes(e.editId||e.id)||!e.editable} scale={scale}/>)}
  </div>{placement.handles}</>;
}

export function SlideCanvas({slide,scale=1,onEdit,onSelect,onInlineEdit,onTextSelect,onTimerMove,onImageChange,onImageDelete,onTextBoxChange,onTextPlacementChange,onContentEdit,selected,lockedElements=[],editable=false,guides,timersInteractive=false,timerStarted}:{slide:ResolvedSlide;scale?:number;onContentEdit?:(changes:ContentEdit[])=>void;onEdit?:(id:string,text:string)=>void;onSelect?:(id:string)=>void;onInlineEdit?:(e:Element,text:string)=>void;onTextSelect?:(text:string)=>void;onTimerMove?:(timer:SlideTimer)=>void;onImageChange?:(id:string,image:ImagePlacement)=>void;onImageDelete?:(id:string)=>void;onTextPlacementChange?:TextPlacementChange;onTextBoxChange?:TextBoxChange;selected?:string;lockedElements?:string[];editable?:boolean;timersInteractive?:boolean;timerStarted?:boolean;guides?:{side:string;width:number;bottom:number}}){
 const canvasRef=useRef<HTMLDivElement>(null),selectionCallback=useRef(onTextSelect);selectionCallback.current=onTextSelect;
 const captureSelection=()=>{
  const selection=window.getSelection();if(!editable||!selection?.rangeCount||selection.isCollapsed)return;
  const range=selection.getRangeAt(0),element=(node:Node)=>(node.nodeType===Node.ELEMENT_NODE?node as HTMLElement:node.parentElement)?.closest('[data-highlight-selectable="true"]');
  const start=element(range.startContainer),end=element(range.endContainer);
  if(start&&start===end&&canvasRef.current?.contains(start))selectionCallback.current?.(selection.toString().trim());
 };
 const captureRef=useRef(captureSelection);captureRef.current=captureSelection;
 useEffect(()=>{
  selectionCallback.current?.('');
  if(!editable)return;
  const capture=()=>captureRef.current();document.addEventListener('selectionchange',capture);
  return()=>document.removeEventListener('selectionchange',capture);
 },[slide.id,editable]);
 return <div style={{width:1920*scale,height:1080*scale,position:'relative',flexShrink:0}}>
  <div ref={canvasRef} className="slide-canvas" onClick={()=>{if(editable)onSelect?.('');}} onPointerDownCapture={()=>selectionCallback.current?.('')} onMouseUp={captureSelection} onKeyUp={captureSelection} style={{width:1920,height:1080,position:'absolute',left:0,top:0,background:slide.background,transform:'scale('+scale+')',transformOrigin:'top left'}}>
   {slide.elements.map((e,i)=>editable&&isContentText(e)?(i===slide.elements.findIndex(isContentText)?contentTextGroups(slide.elements).map(group=><ContentText key={slide.id+':'+group.id} groupId={group.id} slide={{...slide,elements:group.parts}} scale={scale} editable={editable} selected={selected} lockedElements={lockedElements} onSelect={onSelect} onContentEdit={onContentEdit} onInlineEdit={onInlineEdit} onEdit={onEdit} onTextPlacementChange={onTextPlacementChange}/>):null):<RenderElement key={slide.id+':'+e.id} e={e} scale={scale} onTimerMove={onTimerMove} onImageChange={onImageChange} onImageDelete={onImageDelete} onTextBoxChange={onTextBoxChange} onTextPlacementChange={onTextPlacementChange} onEdit={onEdit} onSelect={onSelect} onInlineEdit={onInlineEdit} selected={onInlineEdit?selected===e.id:selected===layerId(e)} locked={lockedElements.includes(e.editId||e.id)} editable={editable} timersInteractive={timersInteractive} timerStarted={timerStarted} timerPaused={slide.elements.some(e=>e.id.startsWith('answer-reveal'))}/>)}
   {guides?.side!=='none'&&guides&&<div className="reserve-guide" style={{left:guides.side==='left'?30:1920-guides.width-30,top:160,width:guides.width,height:790}}>Teacher / webcam</div>}
   {!!guides?.bottom&&<div className="reserve-guide" style={{left:80,bottom:90,width:1760,height:guides.bottom}}>Working space</div>}
  </div>
 </div>;
}
export const AutoSlide=React.memo(function AutoSlide({slide,...props}:Omit<React.ComponentProps<typeof SlideCanvas>,'scale'>&{slide:ResolvedSlide}){const ref=useRef<HTMLDivElement>(null);const[width,setWidth]=useState(240);useEffect(()=>{const ob=new ResizeObserver(entries=>setWidth(entries[0].contentRect.width));if(ref.current)ob.observe(ref.current);return()=>ob.disconnect();},[]);return<div ref={ref} style={{width:'100%',aspectRatio:'16/9',overflow:'hidden'}}><SlideCanvas {...props} slide={slide} scale={width/1920}/></div>;});




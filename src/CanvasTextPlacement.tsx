import {useRef,useState,type PointerEvent} from 'react';
import {Move,RotateCcw} from 'lucide-react';
import type {Element,TextPlacement} from './model';
import type {ResizeCorner} from './slideImages';
import {dragText,placeText,canPlaceText,textFrame} from './textPlacement';
export type TextPlacementChange=(id:string,value:TextPlacement|null)=>void;

export function useCanvasTextPlacement(source:Element,scale:number,enabled:boolean,onChange:TextPlacementChange|undefined,onBegin:()=>void){
 const frame=useRef<HTMLDivElement>(null),drag=useRef<{pointer:number;x:number;y:number;element:Element;mode:'move'|ResizeCorner}|null>(null),[draft,setDraft]=useState<TextPlacement|null>(null);
 const element=draft?placeText(source,draft):source,box=draft||source.textPlacement?element:source.textOrigin||textFrame(source);
 const cancel=()=>{drag.current=null;setDraft(null);};
 const begin=(ev:PointerEvent<HTMLElement>,mode:'move'|ResizeCorner)=>{if(!enabled||!onChange||ev.button!==0||drag.current)return;ev.preventDefault();ev.stopPropagation();onBegin();frame.current?.focus();drag.current={pointer:ev.pointerId,x:ev.clientX,y:ev.clientY,element:source,mode};frame.current?.setPointerCapture(ev.pointerId);};
 const next=(ev:PointerEvent)=>{const start=drag.current!;return dragText(start.element,start.mode,(ev.clientX-start.x)/scale,(ev.clientY-start.y)/scale);};
 const handles=enabled&&onChange&&canPlaceText(source)?<div ref={frame} data-text-transform={source.id} tabIndex={0} role="group" aria-label="Selected text position and size"
  style={{position:'absolute',left:box.x,top:box.y,width:box.w,height:box.h,outline:2/scale+'px solid var(--action-accent)',pointerEvents:'none',zIndex:80,touchAction:'none'}}
  onClick={ev=>ev.stopPropagation()} onPointerMove={ev=>{if(drag.current?.pointer===ev.pointerId)setDraft(next(ev));}}
  onPointerUp={ev=>{if(drag.current?.pointer!==ev.pointerId)return;ev.preventDefault();ev.stopPropagation();const value=next(ev),start=drag.current;cancel();frame.current?.releasePointerCapture(ev.pointerId);if(Math.abs(ev.clientX-start.x)+Math.abs(ev.clientY-start.y)>.5)onChange(source.id,value);}}
  onPointerCancel={cancel} onLostPointerCapture={cancel} onKeyDown={ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();cancel();}}}>
  <div className="native-text-toolbar" style={{position:'absolute',left:0,top:box.y>=34/scale?-32/scale:0,transform:'scale('+1/scale+')',transformOrigin:'top left',pointerEvents:'auto'}}>
   <button type="button" aria-label="Move selected text" title="Move text" onPointerDown={ev=>begin(ev,'move')}><Move size={16}/></button>
   <button type="button" aria-label="Reset text position and size" title="Reset position and size" disabled={!source.textPlacement} onPointerDown={ev=>ev.preventDefault()} onClick={()=>onChange(source.id,null)}><RotateCcw size={15}/></button>
  </div>
  {(['nw','ne','sw','se'] as const).map(corner=><button key={corner} type="button" aria-label={'Resize selected text '+corner} title="Resize text" className="native-text-resize" style={{position:'absolute',width:10/scale,height:10/scale,padding:0,left:corner.includes('w')?-5/scale:undefined,right:corner.includes('e')?-5/scale:undefined,top:corner.includes('n')?-5/scale:undefined,bottom:corner.includes('s')?-5/scale:undefined,border:1.5/scale+'px solid var(--action-accent)',background:'#fff',borderRadius:2/scale,pointerEvents:'auto',touchAction:'none',cursor:corner==='nw'||corner==='se'?'nwse-resize':'nesw-resize'}} onPointerDown={ev=>begin(ev,corner)}/>)}
 </div>:null;
 return{element,handles};
}

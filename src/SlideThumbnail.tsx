import {useEffect,useRef,useState} from 'react';
import type {ResolvedSlide} from './model';
import {AutoSlide} from './SlideCanvas';
export function SlideThumbnail({slides,index}:{slides:ResolvedSlide[];index:number}){
 const ref=useRef<HTMLDivElement>(null),[visible,setVisible]=useState(false);
 useEffect(()=>{if(!ref.current)return;if(typeof IntersectionObserver==='undefined'){setVisible(true);return;}const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{rootMargin:'180px'});observer.observe(ref.current);return()=>observer.disconnect();},[]);
 return <div className="thumb" ref={ref} style={{aspectRatio:'16 / 9'}}>{visible&&<AutoSlide slide={slides[index]}/>}</div>;
}

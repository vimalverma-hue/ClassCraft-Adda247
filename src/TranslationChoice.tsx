import {useEffect,useState} from 'react';
import type {TranslationEngine} from './translation';
export function useTranslationEngine(){
 const[engine,setEngine]=useState<TranslationEngine>('device'),[provider,setProvider]=useState('');
 useEffect(()=>{let mounted=true;fetch('/api/refinement/status').then(r=>r.ok?r.json():null).then(data=>{if(mounted&&data?.available&&['Gemini','OpenAI','Groq'].includes(data.provider))setProvider(data.provider);}).catch(()=>{});return()=>{mounted=false;};},[]);
 return{engine,provider,setEngine};
}
export function TranslationChoice({engine,provider,setEngine}:ReturnType<typeof useTranslationEngine>){return <><label className="field"><span>Translation</span><select aria-label="Translation method" value={engine} onChange={e=>setEngine(e.target.value as TranslationEngine)}>{provider&&<option value="cloud">AI · {provider}</option>}<option value="device">On this device</option><option value="online">Online · MyMemory</option></select></label></>;}

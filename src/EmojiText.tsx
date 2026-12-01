import React,{useState} from 'react';
import {emojiRuns,emojiSource,fontStack,EMOJI_FONT} from './emoji';
function EmojiGlyph({text}:{text:string}){const [failed,setFailed]=useState(false);return failed?<span style={{fontFamily:fontStack(EMOJI_FONT)}}>{text}</span>:<img data-emoji={text} alt={text} draggable={false} src={emojiSource(text)} onError={()=>setFailed(true)} style={{display:'inline-block',width:'1em',height:'1em',verticalAlign:'-.15em'}}/>;}
export function EmojiText({text}:{text:string}){return <>{emojiRuns(text).map((run,i)=>run.emoji?<EmojiGlyph key={i} text={run.text}/>:<React.Fragment key={i}>{run.text}</React.Fragment>)}</>;}

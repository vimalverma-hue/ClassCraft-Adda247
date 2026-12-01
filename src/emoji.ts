export const EMOJI_FONT='Segoe UI Emoji';
export const emojiStack='"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji"';
export const hasEmoji=(text:string)=>/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(text);
export function emojiRuns(text:string){
 const graphemes=[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text)].map(s=>s.segment),runs:{text:string;emoji:boolean}[]=[];
 for(const value of graphemes){const emoji=hasEmoji(value),last=runs.at(-1);if(!emoji&&last&&!last.emoji)last.text+=value;else runs.push({text:value,emoji});}return runs;
}
export const fontStack=(font:string)=>`"${font}","Noto Sans",${emojiStack},sans-serif`;
export function emojiSource(text:string){const value=text.includes('\u200d')?text:text.replace(/\ufe0f/g,'');return '/emoji/'+[...value].map(c=>c.codePointAt(0)!.toString(16)).join('-')+'.svg';}

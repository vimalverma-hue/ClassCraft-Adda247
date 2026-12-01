import {it,expect,vi} from 'vitest';
import {translateWithReferences} from '../src/translationReferences';
it('accepts spaced markers and Hindi marker digits without another request',async()=>{
 const translate=vi.fn(async()=> 'फ्लैट Z X Q R E F ० Q X Z और zxqref १ qxz');
 expect(await translateWithReferences('Flat A and B','en','hi',translate)).toBe('फ्लैट A और B');expect(translate).toHaveBeenCalledTimes(1);
});
it('recovers when the service transliterates internal markers, retaining the complete sentence',async()=>{
 const translate=vi.fn(async(text:string)=>{if(text.includes('ZXQREF'))return 'फ्लैट ए और बी';const ids=text.match(/97\d{5}/g)!;return ids[1]+' के पश्चिम में फ्लैट '+ids[0]+' है।';});
 expect(await translateWithReferences('Flat A is west of B.','en','hi',translate)).toBe('B के पश्चिम में फ्लैट A है।');
 expect(translate).toHaveBeenCalledTimes(2);expect(translate.mock.calls[1][0]).toMatch(/^Flat \d+ is west of \d+\.$/);
});
it('restores reordered, repeated identifiers and grouped Hindi numeric markers without changing real numbers',async()=>{
 const translate=vi.fn(async(text:string)=>{
  if(text.includes('ZXQREF'))return 'marker removed';
  const ids=text.match(/97\d{5}/g)!;
  const localized=(v:string)=>v.replace(/(\d)(?=(\d{3})+$)/g,'$1,').replace(/\d/g,c=>'०१२३४५६७८९'[Number(c)]);
  return `2026: ${localized(ids[1])} से ${localized(ids[0])}, फिर ${localized(ids[2])}। 9,700,001`;
 });
 expect(await translateWithReferences('2026: Flat A and B then A. 9,700,001','en','hi',translate)).toBe('2026: B से A, फिर A। 9,700,001');
});
it('does not retry service errors, an empty result without references, or cancelled requests',async()=>{
 const unavailable=vi.fn(async()=>{throw Error('Quota exceeded');});await expect(translateWithReferences('Flat A','en','hi',unavailable)).rejects.toThrow('Quota');expect(unavailable).toHaveBeenCalledTimes(1);
 const abort=new AbortController(),cancel=vi.fn(async()=>{abort.abort();return 'marker removed';});await expect(translateWithReferences('Flat A','en','hi',cancel,abort.signal)).rejects.toThrow();expect(cancel).toHaveBeenCalledTimes(1);
});
it('rejects genuine missing or duplicated identifiers after the bounded retry',async()=>{
 const translate=vi.fn(async(text:string)=>text+' '+text);await expect(translateWithReferences('Flat A','en','hi',translate)).rejects.toThrow('letter reference');expect(translate).toHaveBeenCalledTimes(4);
});
it('recovers on-device transliteration after both placeholder strategies are removed',async()=>{
 const translate=vi.fn(async(text:string)=>/ZXQREF|97\d{5}/.test(text)?'फ्लैट के संदर्भ': 'बी के पश्चिम में फ्लैट ए है।');
 expect(await translateWithReferences('Flat A is west of B.','en','hi',translate)).toBe('B के पश्चिम में फ्लैट A है।');expect(translate).toHaveBeenCalledTimes(3);
});
it('keeps literal letters out of the translator when even natural references disappear, without changing grammatical के',async()=>{
 const translate=vi.fn(async(text:string)=>text==='is west of'?'के पश्चिम में है':text==='Flat'?'फ्लैट':text==='.'?'.':'संदर्भ हटा दिए गए हैं।');
 expect(await translateWithReferences('Flat K is west of B.','en','hi',translate)).toBe('फ्लैट K के पश्चिम में है B.');
});
it('honours cancellation during the fallback, without applying a partial conversion',async()=>{
 const abort=new AbortController();let calls=0;const translate=vi.fn(async()=>{if(++calls===3)abort.abort();return 'संदर्भ';});
 await expect(translateWithReferences('Flat A','en','hi',translate,abort.signal)).rejects.toThrow();expect(calls).toBe(3);
});

it.each([['en','hi'],['hi','en']] as const)('keeps original paragraph boundaries for %s to %s, with Latin references intact',async(from,to)=>{
 const text=from==='en'?'First paragraph about Flat A.\n\nSecond paragraph about Flat B.\nThird paragraph.':'फ्लैट A वाला पहला अनुच्छेद।\n\nफ्लैट B वाला दूसरा अनुच्छेद।\nतीसरा अनुच्छेद।';
 const translate=vi.fn(async(text:string)=>'Translated '+text.replace(/\s+/g,' '));
 const result=await translateWithReferences(text,from,to,translate);expect(translate).toHaveBeenCalledTimes(3);expect(result.match(/\n+/g)).toEqual(['\n\n','\n']);expect(result).toContain('A');expect(result).toContain('B');expect(result).not.toContain('ZXQREF');
 expect(translate.mock.calls.every(([text])=>!text.includes('\n'))).toBe(true);
});

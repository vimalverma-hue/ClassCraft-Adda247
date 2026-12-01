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
 const translate=vi.fn(async(text:string)=>text+' '+text);await expect(translateWithReferences('Flat A','en','hi',translate)).rejects.toThrow('letter reference');expect(translate).toHaveBeenCalledTimes(3);
});
it('recovers on-device transliteration after both placeholder strategies are removed',async()=>{
 const translate=vi.fn(async(text:string)=>/ZXQREF|97\d{5}/.test(text)?'फ्लैट के संदर्भ': 'बी के पश्चिम में फ्लैट ए है।');
 expect(await translateWithReferences('Flat A is west of B.','en','hi',translate)).toBe('B के पश्चिम में फ्लैट A है।');expect(translate).toHaveBeenCalledTimes(3);
});
it('never translates isolated fragments that can invent a K from Hindi grammatical के',async()=>{
 const translate=vi.fn(async(_text:string)=> 'संदर्भ हटा दिए गए हैं।');
 await expect(translateWithReferences('Flat K is west of B.','en','hi',translate)).rejects.toThrow('letter reference');
 expect(translate).toHaveBeenCalledTimes(3);
 expect(translate.mock.calls.every(call=>String(call[0]).includes('west'))).toBe(true);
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

it('does not mistake the English article A for an additional reference in a Hindi passage',async()=>{
 const translate=vi.fn(async(text:string)=>/ZXQREF|97\d{5}/.test(text)?'broken markers':'A person sits between A and Z. W is neither next to A nor opposite A.');
 expect(await translateWithReferences('A और Z के बीच एक व्यक्ति बैठा है। W न तो A के आसन्न है और न A के विपरीत है।','hi','en',translate)).toBe('A person sits between A and Z. W is neither next to A nor opposite A.');
 expect(translate).toHaveBeenCalledTimes(3);
});
it.each(['JH','IG','I','A≤G<R>V≤T<E<D;I<N>C≥L<U>D=P','A, B, C, D','I).','II).'])('keeps identifier-only input %s exactly, without calling the model',async text=>{
 const translate=vi.fn(async()=> 'changed');expect(await translateWithReferences(text,'en','hi',translate)).toBe(text);expect(translate).not.toHaveBeenCalled();
});
it('protects I in Hindi, reasoning names, quoted words and underscore blanks',async()=>{
 const translate=vi.fn(async(text:string)=>text);
 const samples=[['I और G के बीच दो व्यक्ति हैं।','hi'],['I lives above E__.','en'],['The word "DESECRATION" contains A and I.','en']] as const;
 for(const [text,from] of samples){expect(await translateWithReferences(text,from,from==='hi'?'en':'hi',translate)).toBe(text);expect(translate.mock.lastCall![0]).not.toMatch(/(?<![A-Z])I(?![A-Z])/);}
});
it('allows ordinary English A and I to be translated as words',async()=>{
 const translate=vi.fn(async(text:string)=>{expect(text).toBe('A person said I am ready.');return 'एक व्यक्ति ने कहा मैं तैयार हूँ।';});
 expect(await translateWithReferences('A person said I am ready.','en','hi',translate)).toBe('एक व्यक्ति ने कहा मैं तैयार हूँ।');
});
it('retries long paragraphs as complete sentences without merging source paragraphs',async()=>{
 const translate=vi.fn(async(text:string)=>{
  if(text.includes('पहला')&&text.includes('दूसरा'))return 'broken markers';
  if(text.startsWith('पहला'))return text.replace('पहला','First').replace('है।','is here.');
  if(text.startsWith('दूसरा'))return text.replace('दूसरा','Second').replace('है।','is here.');
  return text;
 });
 expect(await translateWithReferences('पहला A है। दूसरा B है।\n\nतीसरा C है।','hi','en',translate)).toBe('First A is here. Second B is here.\n\nतीसरा C है।');
 expect(translate.mock.calls.every(([text])=>text.includes('है।'))).toBe(true);
});

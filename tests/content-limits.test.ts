import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import JSZip from 'jszip';
import {extractContent,officeZip} from '../src/contentFiles';
import {extractWithOcr} from '../src/ocrContent';
import {MAX_CONTENT_FILE_BYTES} from '../src/contentLimits';
it('processes a real PPTX larger than the old 25 MB cap without losing its native content',async()=>{
 const zip=await JSZip.loadAsync(fs.readFileSync('tests/fixtures/lesson.pptx'));
 zip.file('ppt/media/large-unused.bin',new Uint8Array(26*1024*1024));
 const data=await zip.generateAsync({type:'uint8array',compression:'STORE'});
 expect(data.length).toBeGreaterThan(25*1024*1024);
 const result=await extractContent(data,'large.pptx');expect(result.pages).toBe(4);expect(result.text).toContain('नई दिल्ली');
});
it('passes exactly 100 MB to the document reader and rejects larger input first',async()=>{
 const reader=vi.fn(async()=>({text:'All document content',warnings:[]}));
 await expect(extractContent(new Uint8Array(MAX_CONTENT_FILE_BYTES),'large.pdf',()=>{},{pdf:reader})).resolves.toMatchObject({text:'All document content'});
 expect(reader).toHaveBeenCalledOnce();reader.mockClear();
 await expect(extractContent(new Uint8Array(MAX_CONTENT_FILE_BYTES+1),'large.pdf',()=>{},{pdf:reader})).rejects.toThrow('100 MB');expect(reader).not.toHaveBeenCalled();
});
it('uses the same 100 MB boundary for OCR and preserves cancellation',async()=>{
 const controller=new AbortController();controller.abort();const settings={mode:'auto' as const,language:'hin+eng' as const};
 await expect(extractWithOcr(new Uint8Array(MAX_CONTENT_FILE_BYTES),'large.pptx',settings,controller.signal)).rejects.toMatchObject({name:'AbortError'});
 await expect(extractWithOcr(new Uint8Array(MAX_CONTENT_FILE_BYTES+1),'large.pptx',settings,controller.signal)).rejects.toThrow('100 MB');
});
it('retains the decompressed Office archive safety limit',async()=>{
 const bytes=new Uint8Array(64),view=new DataView(bytes.buffer);view.setUint32(0,0x02014b50,true);view.setUint32(24,151*1024*1024,true);
 await expect(officeZip(bytes)).rejects.toThrow('extraction size limit');
});

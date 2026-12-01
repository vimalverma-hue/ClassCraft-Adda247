import JSZip from 'jszip';

/** Native hanging paragraphs keep the whole bilingual question editable in one box. */
export async function addQuestionIndents(bytes:ArrayBuffer,targets:{index:number;id:string;inset:number}[]){
 const zip=await JSZip.loadAsync(bytes);
 for(const index of new Set(targets.map(t=>t.index))){
  const path=`ppt/slides/slide${index+1}.xml`,file=zip.file(path);if(!file)continue;
  let xml=await file.async('string');
  for(const target of targets.filter(t=>t.index===index))xml=xml.replace(/<p:sp\b[^>]*>[\s\S]*?<\/p:sp>/g,shape=>{
   if(!shape.includes(`name="ClassSlide Text ${target.id}"`))return shape;
   const inset=Math.round(target.inset*6350);let paragraph=0;
   return shape.replace(/<a:p>([\s\S]*?)<\/a:p>/g,(_,content:string)=>{
    const attrs=` marL="${inset}" indent="${paragraph++===0?-inset:0}"`;
    // PptxGenJS can repeat paragraph properties between rich-text runs.
    // Keep one property node at the paragraph start, as required by DrawingML.
    const properties=/<a:pPr\b[^>]*\/>|<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/g;
    const original=content.match(properties)?.[0]||'<a:pPr/>';
    const property=original.replace(/<a:pPr\b([^>]*?)(\/?)>/,(_m:string,old:string,end:string)=>'<a:pPr'+old.replace(/\s(?:marL|indent)="[^"]*"/g,'')+attrs+end+'>');
    const body=property+content.replace(properties,'');
    return'<a:p>'+body+'</a:p>';
   });
  });
  zip.file(path,xml);
 }
 return zip.generateAsync({type:'arraybuffer',compression:'DEFLATE'});
}

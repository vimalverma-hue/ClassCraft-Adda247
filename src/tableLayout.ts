import {measure,wrap} from './parser';
import type {TextStyle} from './model';

export const TABLE_PAD_X=16,TABLE_PAD_Y=14;
type Style=Pick<TextStyle,'size'|'font'|'bold'|'lineHeight'|'hindiFont'|'englishFont'>;
export function tableMetrics(rows:string[][],width:number,style:Style,fixedWidths?:number[]){
 const count=Math.max(1,...rows.map(row=>row.length)),normalized=rows.map(row=>Array.from({length:count},(_,c)=>row[c]||''));
 const minimum=Array.from({length:count},(_,c)=>Math.min(150,Math.max(64,measure(normalized[0]?.[c]||'',style.size,style.font,true,style)+TABLE_PAD_X*2)));
 const desired=minimum.map((min,c)=>Math.max(min,...normalized.map((row,r)=>Math.min(width*.75,Math.max(...row[c].split('\n').map(line=>measure(line,style.size,style.font,r===0||style.bold,style)))+TABLE_PAD_X*2))));
 const spare=width-minimum.reduce((a,b)=>a+b,0),weight=desired.map((v,i)=>Math.max(1,v-minimum[i])),sum=weight.reduce((a,b)=>a+b,0);
 let columnWidths=fixedWidths?.length===count&&fixedWidths.every(w=>Number.isFinite(w)&&w>0)?fixedWidths.map(w=>w*width/fixedWidths.reduce((a,b)=>a+b,0)):minimum.map((min,c)=>spare>=0?min+spare*weight[c]/sum:width/count);
 columnWidths=columnWidths.map(w=>Math.round(w*100)/100);columnWidths[count-1]+=width-columnWidths.reduce((a,b)=>a+b,0);
 const cellLines=normalized.map((row,r)=>row.map((cell,c)=>wrap(cell,Math.max(1,columnWidths[c]-TABLE_PAD_X*2),style.size,style.font,r===0||style.bold,style)));
 const lineHeight=style.size*2*style.lineHeight,rowHeights=cellLines.map(row=>Math.max(1,...row.map(lines=>lines.length))*lineHeight+TABLE_PAD_Y*2);
 return{rows:normalized,columnWidths,cellLines,rowHeights,lineHeight};
}

/** Repeat the header; split tall cell content across pages without shrinking its font. */
export function tablePages(rows:string[][],width:number,height:number,style:Style){
 const metrics=tableMetrics(rows,width,style),header=metrics.rows[0]||[],headerHeight=metrics.rowHeights[0]||0;
 if(headerHeight>height)throw Error('Table heading is too tall for the teaching space. Shorten the heading or reduce the font size.');
 if(rows.length>1&&height-headerHeight<metrics.lineHeight+TABLE_PAD_Y*2)throw Error('Not enough space for a table heading and one row at this font size.');
 const pages:string[][][]=[],page=()=>{if(current.length>1){pages.push(current);current=[header];used=headerHeight;}};
 let current=[header],used=headerHeight;
 for(let r=1;r<metrics.rows.length;r++){
  const row=metrics.rows[r],rh=metrics.rowHeights[r];
  if(rh<=height-headerHeight){if(used+rh>height)page();current.push(row);used+=rh;continue;}
  let offset=0;const lines=metrics.cellLines[r],total=Math.max(...lines.map(cell=>cell.length));
  while(offset<total){let capacity=Math.floor((height-used-TABLE_PAD_Y*2)/metrics.lineHeight);if(capacity<1){page();capacity=Math.floor((height-used-TABLE_PAD_Y*2)/metrics.lineHeight);}
   const count=Math.min(capacity,total-offset);current.push(lines.map(cell=>cell.slice(offset,offset+count).join('\n')));used+=count*metrics.lineHeight+TABLE_PAD_Y*2;offset+=count;if(offset<total)page();
  }
 }
 if(current.length>1||!pages.length)pages.push(current);
 return{pages,columnWidths:metrics.columnWidths};
}

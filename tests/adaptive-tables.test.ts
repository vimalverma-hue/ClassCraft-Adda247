import {it,expect} from 'vitest';import fs from 'node:fs';import JSZip from 'jszip';
import {newProject,blankSlide,type TemplateSet} from '../src/model';
import {parseContent,paginateSlide,contentGeometry} from '../src/parser';
import {tableMetrics} from '../src/tableLayout';
import {resolveSlide} from '../src/layout';
import {htmlText} from '../src/contentFiles';
const templates=JSON.parse(fs.readFileSync('public/templates/manifest.json','utf8')) as TemplateSet;
it('assigns room to long columns and keeps all columns inside the available width',()=>{const p=newProject(),rows=[['No.','Description'],['1','A long teaching note about the Constitution and the fundamental rights of citizens.']];const metrics=tableMetrics(rows,1760,p.style);expect(metrics.columnWidths[1]).toBeGreaterThan(metrics.columnWidths[0]*3);expect(metrics.columnWidths.reduce((a,b)=>a+b,0)).toBeCloseTo(1760);expect(metrics.cellLines[1][1].join(' ')).toContain('fundamental rights');});
it('paginates very tall bilingual rows with repeated headers and no missing cell text',()=>{
 const p=newProject(),rows=[['Year','Notes'],['1950',('संविधान लागू हुआ। Constitution took effect. ').repeat(100)],['1951','Next entry']];
 const s={...blankSlide(),layout:'table' as const,blocks:[{id:'table',kind:'table' as const,rows,text:'',answer:'',group:0}]};const slides=paginateSlide(p,s);expect(slides.length).toBeGreaterThan(2);
 const notes=slides.flatMap(s=>s.blocks[0].rows!.slice(1)).map(row=>row[1]).join(' ').replace(/\s+/g,' ').trim();expect(notes).toBe((rows[1][1]+' '+rows[2][1]).replace(/\s+/g,' ').trim());
 for(const slide of slides){expect(slide.blocks[0].rows![0]).toEqual(rows[0]);expect(slide.blocks[0].columnWidths).toEqual(slides[0].blocks[0].columnWidths);const resolved=resolveSlide(p,slide,templates,0);expect(resolved.warnings).toEqual([]);const table=resolved.elements.find(e=>e.kind==='table')!;expect(table.h).toBeLessThanOrEqual(contentGeometry(p,slide).h+1);}
});
it('recognizes Markdown and pasted HTML tables as one table each',()=>{
 expect(parseContent('Topic\n\n| Year | Notes |\n| --- | --- |\n| 1950 | संविधान |\n| 1951 | 📚 Books |').filter(b=>b.kind==='table')[0].rows).toHaveLength(3);
 const text=htmlText('<table><tr><th>Year</th><th>Notes</th></tr><tr><td>1950</td><td>संविधान</td></tr><tr><td>1951</td><td>📚 Books</td></tr></table>');expect(parseContent(text)).toHaveLength(1);expect(parseContent(text)[0].rows).toHaveLength(3);
});

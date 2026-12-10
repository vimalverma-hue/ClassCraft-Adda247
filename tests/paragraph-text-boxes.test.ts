import {it,expect} from 'vitest';
import {contentTextGroups} from '../src/contentTextBox';
import {placeText} from '../src/textPlacement';
import {contentTextBody} from '../src/contentTextExport';
import type {Element} from '../src/model';
it('separates paragraph columns into native editable bodies',()=>{
 const parts:Element[]=[{id:'body',kind:'text',text:'English paragraph',x:80,y:160,w:820,h:60,size:20},{id:'body-translation',kind:'text',text:'हिंदी अनुच्छेद',x:1020,y:160,w:820,h:60,size:20},{id:'language-divider',kind:'rect',x:960,y:160,w:2,h:800}];
 const groups=contentTextGroups(parts);expect(groups).toHaveLength(2);expect(contentTextBody(groups[0].parts)).toContain('English');expect(contentTextBody(groups[0].parts)).not.toContain('हिंदी');expect(contentTextBody(groups[1].parts)).toContain('हिंदी');
});
it('clamps text resizing and movement to its language column',()=>{
 const e:Element={id:'slide-content-left',kind:'text',x:80,y:160,w:820,h:500,size:20,textBounds:{x:80,y:160,w:820,h:800}};
 for(const scale of [.5,1,3]){const result=placeText(e,{dx:1500,dy:1000,scale});expect(result.x).toBeGreaterThanOrEqual(80);expect(result.x+result.w).toBeLessThanOrEqual(900);expect(result.y+result.h).toBeLessThanOrEqual(960);}
});

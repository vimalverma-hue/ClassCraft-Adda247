import type {Project} from './model';
import {auditSources} from './parser';
/** Formatting does not change source coverage. Avoid parsing a whole book per colour input. */
export function createSourceAuditor(){let previous:Project|undefined,result:ReturnType<typeof auditSources>;return(p:Project)=>{
 const before=previous,unchanged=before&&before.source===p.source&&before.contentMode===p.contentMode&&before.slides.length===p.slides.length&&p.slides.every((s,i)=>{const a=before.slides[i];return a===s||a.text===s.text&&a.sourceIds===s.sourceIds&&a.layout===s.layout&&a.preserveSource===s.preserveSource&&a.asIsFlow===s.asIsFlow;});
 if(!unchanged)result=auditSources(p);previous=p;return result;
};}

/** Lote 4 · contrato común de intentos: actividad, respuestas, calificación del servidor y avance. */
import {TOOL_LABS,TOOL_LABS_VERSION,checkLab,type LabAnswer,type ToolLab} from './tool-labs';
import {TOOL_LABS_ADVANCED,TOOL_LABS_ADVANCED_VERSION} from './tool-labs-advanced';

export type ActivityKind='tool_lab';
export type LabEntry={lab:ToolLab;level:'basic'|'advanced';version:string};
export const LAB_ENTRIES:LabEntry[]=[
 ...TOOL_LABS.map(lab=>({lab,level:'basic' as const,version:TOOL_LABS_VERSION})),
 ...TOOL_LABS_ADVANCED.map(lab=>({lab,level:'advanced' as const,version:TOOL_LABS_ADVANCED_VERSION})),
];
export const findLab=(key:unknown)=>typeof key==='string'?LAB_ENTRIES.find(e=>e.lab.key===key)??null:null;

/** Validates untrusted answers against the lab shape; null means the payload is malformed. */
export function parseLabAnswers(lab:ToolLab,raw:unknown):LabAnswer[]|null{
 if(!Array.isArray(raw)||raw.length!==lab.tasks.length)return null;
 const out:LabAnswer[]=[];
 for(const [i,task] of lab.tasks.entries()){
  const v=raw[i];
  if(v===null||v===''){out.push(null);continue;}
  if(task.kind==='choice'){if(!Number.isInteger(v)||v<0||v>=task.options.length)return null;out.push(v);}
  else{if(typeof v!=='string'&&typeof v!=='number'||String(v).length>40)return null;out.push(typeof v==='number'?v:v.trim());}
 }
 return out;
}
/** Server-side grade. Unanswered tasks count as incorrect in the stored score. */
export function gradeLabAttempt(entry:LabEntry,raw:unknown){
 const answers=parseLabAnswers(entry.lab,raw);if(!answers)return null;
 const r=checkLab(entry.lab,answers);
 return {answers,results:r.results.map(x=>x===true),display:r.results,correct:r.correct,total:r.total};
}

export type ProgressRow={activity_key:string;attempts:number;best_correct:number;total:number;mastered:boolean;last_at:string};
/** Summary for a person or a company. Rows from labs no longer offered are ignored. */
export function summarizeProgress(rows:ProgressRow[]){
 const known=rows.filter(r=>findLab(r.activity_key));
 return {labs:LAB_ENTRIES.length,started:new Set(known.map(r=>r.activity_key)).size,mastered:new Set(known.filter(r=>r.mastered).map(r=>r.activity_key)).size,attempts:known.reduce((n,r)=>n+r.attempts,0)};
}
/** Company view: one line per member with mastered labs and attempts. */
export function teamProgress(rows:(ProgressRow&{user_id:string;display_name:string|null})[]){
 const people=new Map<string,{user_id:string;name:string|null;rows:ProgressRow[]}>();
 for(const r of rows){const p=people.get(r.user_id)??{user_id:r.user_id,name:r.display_name,rows:[]};p.rows.push(r);people.set(r.user_id,p);}
 return [...people.values()].map(p=>({user_id:p.user_id,name:p.name,...summarizeProgress(p.rows),last_at:p.rows.reduce((m,r)=>r.last_at>m?r.last_at:m,'')})).sort((a,b)=>b.mastered-a.mastered||b.attempts-a.attempts);
}

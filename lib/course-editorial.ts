/**
 * Bloque 2 · AC-07 · Editor y aprobaciones de cursos. Contrato puro: contenido acotado, huella
 * estable, transiciones y permiso que exige cada acción. La regla de cuatro ojos y el estado
 * esperado se vuelven a comprobar en la base de datos (course_editorial_transition).
 */
import {parsePrerequisites,type CoursePrerequisite} from './course-prerequisites.ts';
import {createHash} from "node:crypto";

export const COURSE_STATES=["draft","in_review","changes_requested","approved","published","superseded"] as const;
export type CourseState=typeof COURSE_STATES[number];
export type CourseAction="submit"|"approve"|"request_changes"|"reopen"|"publish";
export type CourseLesson={title:string;body:string;minutes:number};
export type CourseModule={title:string;lessons:CourseLesson[]};
export type CourseContent={title:string;summary:string;audience:string;modules:CourseModule[];prerequisites?:CoursePrerequisite[]};

export const STATE_LABELS:Record<CourseState,string>={draft:"Borrador",in_review:"En revisión",changes_requested:"Cambios solicitados",approved:"Aprobado",published:"Publicado",superseded:"Reemplazado"};
export const ACTION_LABELS:Record<CourseAction,string>={submit:"Enviar a revisión",approve:"Aprobar",request_changes:"Solicitar cambios",reopen:"Reabrir para editar",publish:"Publicar versión"};
export const ACTION_PERMISSION:Record<CourseAction,"academic.edit"|"academic.approve">={submit:"academic.edit",reopen:"academic.edit",approve:"academic.approve",request_changes:"academic.approve",publish:"academic.approve"};
const TRANSITIONS:Record<CourseAction,{from:CourseState[];to:CourseState}>={
 submit:{from:["draft","changes_requested"],to:"in_review"},approve:{from:["in_review"],to:"approved"},
 request_changes:{from:["in_review"],to:"changes_requested"},reopen:{from:["changes_requested"],to:"draft"},publish:{from:["approved"],to:"published"},
};
export const LIMITS={title:120,summary:1200,audience:300,modules:20,lessons:30,lessonTitle:160,body:8000,minutes:240};

export function nextState(state:CourseState,action:CourseAction):CourseState|null{
 return TRANSITIONS[action]?.from.includes(state)?TRANSITIONS[action].to:null;
}
export function availableActions(state:CourseState,permissions:ReadonlySet<string>,isContributor:boolean):CourseAction[]{
 return (Object.keys(TRANSITIONS) as CourseAction[]).filter(a=>nextState(state,a)&&permissions.has(ACTION_PERMISSION[a])&&!(isContributor&&ACTION_PERMISSION[a]==="academic.approve"));
}
export const isCourseAction=(v:unknown):v is CourseAction=>typeof v==="string"&&Object.hasOwn(TRANSITIONS,v);
export const isCourseState=(v:unknown):v is CourseState=>typeof v==="string"&&(COURSE_STATES as readonly string[]).includes(v);

const text=(v:unknown,max:number,min=1)=>typeof v==="string"&&v.trim().length>=min&&v.length<=max;
/** Returns normalized content or null. Unknown fields are dropped, never stored. */
export function parseCourseContent(raw:unknown):CourseContent|null{
 if(!raw||typeof raw!=="object")return null;
 const r=raw as Record<string,unknown>;
 if(!text(r.title,LIMITS.title,3)||!text(r.summary,LIMITS.summary,20)||!text(r.audience,LIMITS.audience,3))return null;
 if(!Array.isArray(r.modules)||r.modules.length<1||r.modules.length>LIMITS.modules)return null;
 const modules:CourseModule[]=[];
 for(const m of r.modules){
  if(!m||typeof m!=="object"||!text((m as CourseModule).title,LIMITS.lessonTitle,3))return null;
  const lessons=(m as CourseModule).lessons;
  if(!Array.isArray(lessons)||lessons.length<1||lessons.length>LIMITS.lessons)return null;
  const out:CourseLesson[]=[];
  for(const l of lessons){
   if(!l||typeof l!=="object"||!text(l.title,LIMITS.lessonTitle,3)||!text(l.body,LIMITS.body,20))return null;
   if(!Number.isInteger(l.minutes)||l.minutes<1||l.minutes>LIMITS.minutes)return null;
   out.push({title:l.title.trim(),body:l.body.trim(),minutes:l.minutes});
  }
  modules.push({title:(m as CourseModule).title.trim(),lessons:out});
 }
 const prerequisites=r.prerequisites===undefined?[]:parsePrerequisites(r.prerequisites,modules);
 if(prerequisites===null)return null;
 return {...(prerequisites.length?{prerequisites}:{}),title:(r.title as string).trim(),summary:(r.summary as string).trim(),audience:(r.audience as string).trim(),modules};
}
export function courseHash(content:CourseContent){return createHash("sha256").update(JSON.stringify(content)).digest("hex");}
export const totalMinutes=(c:CourseContent)=>c.modules.reduce((n,m)=>n+m.lessons.reduce((k,l)=>k+l.minutes,0),0);

/**
 * The editor form uses one textarea per module: lines "## Lección | minutos" open a lesson and the
 * following lines are its body. Plain text keeps the editor usable on phones without a rich editor.
 */
export function modulesFromForm(titles:string[],bodies:string[]):CourseModule[]|null{
 // Paired fields must stay paired. Never discard unheaded text or truncate a malformed duration.
 if(titles.length!==bodies.length||titles.length>LIMITS.modules)return null;
 const modules:CourseModule[]=[];
 for(let i=0;i<titles.length;i++){
  const title=titles[i],body=bodies[i].replace(/\r\n?/g,"\n");
  if(!title.trim()&&!body.trim())continue;
  const chunks=body.split(/^## /m);
  if(chunks[0].trim()||chunks.length===1||chunks.length-1>LIMITS.lessons)return null;
  const lessons:CourseLesson[]=[];
  for(const chunk of chunks.slice(1)){
   const [head,...rest]=chunk.split("\n"),separator=head.lastIndexOf("|");
   if(separator<0)return null;
   const duration=head.slice(separator+1).trim();
   if(!/^[0-9]{1,3}$/.test(duration))return null;
   lessons.push({title:head.slice(0,separator).trim(),minutes:Number(duration),
    body:rest.join("\n").replace(/^\\(\\*## )/gm,"$1").trim()});
  }
  modules.push({title,lessons});
 }
 return modules;
}
/** Escape lesson-like lines in bodies so saving an existing course preserves its structure. */
export function moduleToForm(m:CourseModule){return m.lessons.map(l=>`## ${l.title} | ${l.minutes}\n${l.body.replace(/^(\\*## )/gm,"\\$1")}`).join("\n\n");}
export const EMPTY_COURSE:CourseContent={title:"",summary:"",audience:"",modules:[{title:"",lessons:[]}]};

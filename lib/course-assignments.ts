/**
 * Roadmap · Asignar cursos completos por competencia y equipo (producción). Contrato puro:
 * activación, validación del formulario y estado de avance. El avance es lectura de lecciones del
 * curso publicado: no evalúa desempeño, no certifica y no decide ascensos.
 */
import {ASSIGNABLE_COMPETENCIES,type AssignableCompetency,type Emphasis} from "./draft-course-assignment-policy.ts";
import {publishedCoursesEnabled} from "./published-courses.ts";
export {ASSIGNABLE_COMPETENCIES};
export const EMPHASIS_LABELS:Record<Emphasis,string>={base:"Base · practicar",focused:"Enfoque · reforzar",intensive:"Intensivo · práctica y revisión"};
export const courseAssignmentsEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_COURSE_ASSIGNMENTS==="1"&&publishedCoursesEnabled(env);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type AssignmentInput={course:string;team:string|null;targets:string[];competency:AssignableCompetency;emphasis:Emphasis;due:string};
/** Due date: real calendar day, from today (CDMX) up to one year ahead. */
export function validDue(due:string,today=new Date().toLocaleDateString("en-CA",{timeZone:"America/Mexico_City"})){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(due))return false;
 const d=new Date(due+"T12:00:00Z");if(Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==due)return false;
 const limit=new Date(today+"T12:00:00Z");limit.setUTCFullYear(limit.getUTCFullYear()+1);
 return due>=today&&d<=limit;
}
export function parseAssignmentForm(f:{course:unknown;team:unknown;targets:unknown[];competency:unknown;emphasis:unknown;due:unknown},today?:string):AssignmentInput|null{
 const course=String(f.course??""),team=String(f.team??""),competency=String(f.competency??""),emphasis=String(f.emphasis??""),due=String(f.due??"");
 const targets=[...new Set(f.targets.map(String))];
 if(!UUID.test(course)||(team&&!UUID.test(team))||targets.length>500||targets.some(t=>!UUID.test(t)))return null;
 if(!team&&!targets.length)return null;
 if(!(ASSIGNABLE_COMPETENCIES as readonly string[]).includes(competency)||!Object.hasOwn(EMPHASIS_LABELS,emphasis)||!validDue(due,today))return null;
 return {course,team:team||null,targets,competency:competency as AssignableCompetency,emphasis:emphasis as Emphasis,due};
}
export type AssignmentStatus="done"|"in_progress"|"not_started"|"overdue";
export const STATUS_LABELS:Record<AssignmentStatus,string>={done:"Leído",in_progress:"En curso",not_started:"Sin empezar",overdue:"Vencido"};
export function assignmentStatus(read:number,total:number,dueAt:string,now=Date.now()):AssignmentStatus{
 if(total>0&&read>=total)return "done";
 if(Date.parse(dueAt)<now)return "overdue";
 return read>0?"in_progress":"not_started";
}

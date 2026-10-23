/**
 * Add-on empresas · Playbooks propios. Contrato puro: activación, contenido y avance por versión.
 * El contenido usa el mismo formato y validador que los cursos (módulos con pasos «## Paso | minutos»).
 * Leer un paso no evalúa desempeño ni certifica competencias.
 */
import {parseCourseContent,type CourseContent} from "./course-editorial.ts";
import {courseProgress,type LessonRef} from "./published-courses.ts";
export const playbooksEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_PLAYBOOKS==="1";
export type PlaybookState="draft"|"published"|"archived";
export const PLAYBOOK_STATES:Record<PlaybookState,string>={draft:"Borrador",published:"Publicado",archived:"Archivado"};
export const parsePlaybookContent=(raw:unknown):CourseContent|null=>parseCourseContent(raw);
/** Reads from an older version never count: a changed process must be read again. */
export function playbookProgress(content:CourseContent,version:number,reads:readonly (LessonRef&{version:number})[]){
 return courseProgress(content,reads.filter(r=>r.version===version));
}

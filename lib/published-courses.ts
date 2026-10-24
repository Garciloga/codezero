/**
 * Bloque 2 · AC-07 · Cursos publicados para alumnos. Contrato puro: activación, índice de lecciones
 * y avance de lectura. El catálogo editorial publicado convive aparte del catálogo en código; leer no
 * acredita competencias, no emite certificados y no cuenta como evidencia revisada.
 */
import type {CourseContent} from "./course-editorial.ts";
import {unmetPrerequisites} from './course-prerequisites.ts';
export const publishedCoursesEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_PUBLISHED_COURSES==="1";
export type LessonRef={module:number;lesson:number};
export type CourseProgress={read:number;total:number;percent:number;next:LessonRef|null};
export const lessonKey=(r:LessonRef)=>r.module+":"+r.lesson;
export const isSlug=(v:unknown):v is string=>typeof v==="string"&&/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)&&v.length>=3&&v.length<=60;
export function lessonRefs(content:CourseContent):LessonRef[]{
 return content.modules.flatMap((m,module)=>m.lessons.map((_,lesson)=>({module,lesson})));
}
export function lessonExists(content:CourseContent,r:LessonRef){
 return Number.isInteger(r.module)&&Number.isInteger(r.lesson)&&Boolean(content.modules[r.module]?.lessons[r.lesson]);
}
/** Progress counts only lessons that still exist in the published version; stale reads are ignored. */
export function courseProgress(content:CourseContent,reads:readonly LessonRef[]):CourseProgress{
 const refs=lessonRefs(content),done=new Set(reads.filter(r=>!unmetPrerequisites(content,r,reads).length).map(lessonKey));
 const read=refs.filter(r=>done.has(lessonKey(r))).length;
 return {read,total:refs.length,percent:refs.length?Math.round(read/refs.length*100):0,next:refs.find(r=>!done.has(lessonKey(r)))??null};
}
export function parseLessonRef(module:unknown,lesson:unknown):LessonRef|null{
 if(typeof module!=="string"||typeof lesson!=="string"||!/^\d{1,2}$/.test(module)||!/^\d{1,2}$/.test(lesson))return null;
 const m=Number(module),l=Number(lesson);
 return m<20&&l<30?{module:m,lesson:l}:null;
}

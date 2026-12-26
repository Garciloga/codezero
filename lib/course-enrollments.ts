/**
 * Inscripción voluntaria a cursos publicados. Contrato puro (sin servidor ni base).
 *  - Leer un curso publicado no exige inscripción: inscribirse solo lo guarda en «Mis cursos».
 *  - La baja conserva el avance; reinscribirse continúa donde iba.
 *  - Un curso asignado por la empresa no admite baja voluntaria.
 */
export type EnrollmentFacts={enrolled:boolean;assigned:boolean;everEnrolled:boolean;read:number};
export type EnrollmentView={mine:boolean;badge:'assigned'|'enrolled'|null;action:'enroll'|'withdraw'|null};
/** «Mis cursos»: asignados, inscritos y los que ya tenían avance sin haberse inscrito nunca. */
export function enrollmentView(f:EnrollmentFacts):EnrollmentView{
 if(f.assigned)return {mine:true,badge:'assigned',action:null};
 if(f.enrolled)return {mine:true,badge:'enrolled',action:'withdraw'};
 return {mine:!f.everEnrolled&&f.read>0,badge:null,action:'enroll'};
}
export const ENROLLMENT_ERRORS:Record<string,string>={
 ASSIGNED_BY_COMPANY:'Tu empresa te asignó este curso, así que no puedes darte de baja.',
 COURSE_UNAVAILABLE:'Este curso dejó de estar publicado.',ENROLLMENT_CLOSED:'Este curso no está abierto a inscripción.',
 FORBIDDEN:'No tienes permiso para completar esta acción.',ENROLLMENT_FAILED:'No pudimos guardar tu inscripción. Inténtalo de nuevo.',
};
export const ENROLLMENT_DONE:Record<string,string>={enroll:'Te inscribiste. El curso ya está en «Mis cursos».',withdraw:'Te diste de baja. Tu avance se conserva por si vuelves.'};
export const enrollmentErrorCode=(message:string|undefined)=>Object.keys(ENROLLMENT_ERRORS).find(k=>message?.includes(k))??'ENROLLMENT_FAILED';

import 'server-only';
import {createAdminSupabase} from './admin';
/** Inscripciones y asignaciones propias. La identidad llega de la sesión; null = no se pudo leer (no se inventa un estado). */
export async function loadEnrollments(userId:string,courseIds:string[]){
 if(!courseIds.length)return {enrolled:new Set<string>(),ever:new Set<string>(),dueByCourse:new Map<string,string>()};
 const admin=createAdminSupabase();
 const [rows,assigned]=await Promise.all([
  admin.from('course_enrollments').select('course_id,withdrawn_at').eq('user_id',userId).in('course_id',courseIds).order('enrolled_at',{ascending:false}).limit(1000),
  admin.from('organization_course_assignments').select('course_id,due_at,organization_id').eq('user_id',userId).in('course_id',courseIds).is('revoked_at',null).limit(500),
 ]);
 if(rows.error||assigned.error)return null;
 const orgs=[...new Set((assigned.data??[]).map(a=>String(a.organization_id)))];
 // Una asignación solo cuenta mientras la persona siga activa en esa empresa (mismo criterio que el SQL).
 const active=orgs.length?await admin.from('organization_memberships').select('organization_id,organizations!inner(active)').eq('user_id',userId).eq('active',true).eq('organizations.active',true).in('organization_id',orgs):null;
 if(active?.error)return null;
 const live=new Set((active?.data??[]).map(m=>String(m.organization_id))),dueByCourse=new Map<string,string>();
 for(const a of assigned.data??[]){
  if(!live.has(String(a.organization_id)))continue;
  const prev=dueByCourse.get(a.course_id);if(!prev||a.due_at<prev)dueByCourse.set(a.course_id,a.due_at);
 }
 return {enrolled:new Set((rows.data??[]).filter(r=>!r.withdrawn_at).map(r=>String(r.course_id))),ever:new Set((rows.data??[]).map(r=>String(r.course_id))),dueByCourse};
}

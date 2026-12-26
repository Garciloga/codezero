import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {workspaceEnabled,isUuid} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {validateCompanyContent} from '../../../../lib/company-course-content';
import {ENROLLMENT_DONE,ENROLLMENT_ERRORS} from '../../../../lib/course-enrollments';
import LocalizedContent from '../../../components/localization/server';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import { Button, TextArea, TextField } from "../../../ui";
import "../team-governance.css";
export const dynamic='force-dynamic';
export const metadata={title:'Cursos de la empresa | Garciloga',robots:{index:false,follow:false}};
const MANAGERS=['owner','admin','manager','supervisor'];
const STATES:Record<string,string>={draft:'Borrador',in_review:'Pendiente de aprobación',changes_requested:'Correcciones solicitadas',published:'Publicado'};
export default async function CompanyCourses({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{error?:string;done?:string}>}){
 const {organizationId:org}=await params;
 if(!isUuid(org)||!workspaceEnabled()||process.env.GARCILOGA_COMPANY_COURSES!=='1')notFound();
 const s=await workspaceUser();if(!s)redirect('/login');if(s.profile?.status!=='active')notFound();
 const {data:own,error:memberError}=await s.supabase.from('organization_memberships').select('role').eq('organization_id',org).eq('user_id',s.user.id).eq('active',true).maybeSingle();
 if(memberError||!own)notFound();
 const {data:company,error:companyError}=await s.supabase.from('organizations').select('name').eq('id',org).eq('active',true).maybeSingle();
 if(companyError||!company)notFound();
 const isManager=MANAGERS.includes(own.role),isApprover=['owner','admin'].includes(own.role);
 const admin=createAdminSupabase();
 const [courses,assignments,enrollments]=await Promise.all([
  admin.from('company_authored_courses').select('id,created_by,status,content,review_note,updated_at,open_enrollment').eq('organization_id',org).order('updated_at',{ascending:false}).limit(300),
  admin.from('company_course_assignments').select('course_id,due_at').eq('organization_id',org).eq('user_id',s.user.id).is('revoked_at',null).limit(300),
  admin.from('company_course_enrollments').select('course_id').eq('organization_id',org).eq('user_id',s.user.id).is('withdrawn_at',null).limit(300)
 ]);
 if(courses.error||assignments.error||enrollments.error)throw Error('COMPANY_COURSES_UNAVAILABLE');
 const assigned=new Map((assignments.data??[]).map(a=>[a.course_id,a]));
 const enrolled=new Set((enrollments.data??[]).map(e=>e.course_id));
 const published=(courses.data??[]).filter(c=>c.status==='published');
 const visible=isManager?(courses.data??[]).filter(c=>c.status==='published'||c.created_by===s.user.id||isApprover):[];
 const mineCourses=published.filter(c=>assigned.has(c.id)||enrolled.has(c.id)),open=published.filter(c=>c.open_enrollment&&!assigned.has(c.id)&&!enrolled.has(c.id));
 const enrollForm=(id:string,action:'enroll'|'withdraw',title:string)=><form method="post" action="/api/teams/company-courses" className="team-inline-form">
   <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="course_id" value={id}/><input type="hidden" name="from" value="list"/>
   <Button type="submit" name="action" value={action} variant={action==='enroll'?'primary':'ghost'} aria-label={(action==='enroll'?'Inscribirme en ':'Darme de baja de ')+title}>{action==='enroll'?'Inscribirme':'Darme de baja'}</Button></form>;
 const q=await searchParams;
 return <LocalizedContent><main className="wrap team-development-page gds-app team-governance">
  <header className="gx-heading"><p className="gx-eyebrow">{company.name} · Academia privada</p><h1>Cursos de tu empresa</h1></header>
  <p>Tu empresa puede preparar y publicar formación para sus equipos sin modificar los cursos oficiales de Garciloga. Solo miembros activos autorizados pueden acceder.</p>
  {q.error&&<p role="alert">{ENROLLMENT_ERRORS[q.error]??'No se pudo crear el curso. Comprueba el título y la descripción.'}</p>}{q.done&&ENROLLMENT_DONE[q.done]&&<p role="status">{ENROLLMENT_DONE[q.done]}</p>}
  {(!isManager||mineCourses.length>0)&&<section className="card"><h2>Mis cursos</h2>
   {mineCourses.length?<ul className="team-stack-gap">{mineCourses.map(c=>{const content=validateCompanyContent(c.content,true);if(!content)return null;const due=assigned.get(c.id);
    return <li key={c.id}><Link prefetch={false} href={`/teams/${org}/company-courses/${c.id}`}><strong>{content.title}</strong></Link>
     {due?<p className="muted">Asignado por tu empresa · Fecha objetivo: {new Date(due.due_at).toLocaleDateString('es-MX',{timeZone:'America/Mexico_City'})}</p>:enrollForm(c.id,'withdraw',content.title)}</li>;})}</ul>
    :<p>Todavía no tienes cursos de tu empresa.</p>}
  </section>}
  {open.length>0&&<section className="card"><h2>Abiertos a inscripción</h2><p>Puedes inscribirte por tu cuenta y darte de baja cuando quieras. Tu avance se conserva.</p>
   <ul className="team-stack-gap">{open.map(c=>{const content=validateCompanyContent(c.content,true);if(!content)return null;
    return <li key={c.id}><Link prefetch={false} href={`/teams/${org}/company-courses/${c.id}`}><strong>{content.title}</strong></Link><p className="muted">{content.summary}</p>{enrollForm(c.id,'enroll',content.title)}</li>;})}</ul>
  </section>}
  {isManager&&<section className="card"><h2>Crear un curso nuevo</h2>
   <p>El curso nace como borrador. Antes de publicarse debe revisarlo otra persona con rol de administrador empresarial.</p>
   <form method="post" action="/api/teams/company-courses">
    <input type="hidden" name="action" value="create"/><input type="hidden" name="organization_id" value={org}/>
    <TextField label="Título" name="title" maxLength={120} minLength={3} placeholder="Atención al cliente · Nuestro proceso" isRequired />
    <TextArea label="Descripción" name="summary" maxLength={1200} minLength={20} placeholder="Qué aprenderá el equipo y cómo aplicarlo en su trabajo." isRequired rows={3} />
    <Button type="submit">Crear borrador</Button>
   </form>
  </section>}
  {isManager&&<section className="card"><h2>Cursos y revisiones</h2>
   {visible.length?<ul className="team-stack-gap">{visible.map(c=>{
    const content=validateCompanyContent(c.content,true);if(!content)return null;
    return <li key={c.id}>
     <Link prefetch={false} href={`/teams/${org}/company-courses/${c.id}`}><strong>{content.title}</strong></Link>
     {' '}<span className="pill">{STATES[c.status]??c.status}</span>
     {c.created_by===s.user.id&&<span className="pill">Creado por mí</span>}
     {c.open_enrollment&&<span className="pill">Abierto a inscripción</span>}
     {c.status==='changes_requested'&&c.created_by===s.user.id&&c.review_note&&<p role="status">{c.review_note}</p>}
    </li>;
   })}</ul>:<p>Todavía no hay cursos. Crea el primero para tu empresa.</p>}
  </section>}
  <p><Link className="btn secondary" href={`/teams/${org}/academy`}>Volver a la academia</Link></p>
 </main></LocalizedContent>;
}

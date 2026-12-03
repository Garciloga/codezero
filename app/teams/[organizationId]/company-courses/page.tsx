import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {workspaceEnabled,isUuid} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {validateCompanyContent} from '../../../../lib/company-course-content';
import LocalizedContent from '../../../components/localization/server';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import { Button, TextArea, TextField } from "../../../ui";
import "../team-governance.css";
export const dynamic='force-dynamic';
export const metadata={title:'Cursos de la empresa | Garciloga',robots:{index:false,follow:false}};
const MANAGERS=['owner','admin','manager','supervisor'];
const STATES:Record<string,string>={draft:'Borrador',in_review:'Pendiente de aprobación',changes_requested:'Correcciones solicitadas',published:'Publicado'};
export default async function CompanyCourses({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{error?:string}>}){
 const {organizationId:org}=await params;
 if(!isUuid(org)||!workspaceEnabled()||process.env.GARCILOGA_COMPANY_COURSES!=='1')notFound();
 const s=await workspaceUser();if(!s)redirect('/login');if(s.profile?.status!=='active')notFound();
 const {data:own,error:memberError}=await s.supabase.from('organization_memberships').select('role').eq('organization_id',org).eq('user_id',s.user.id).eq('active',true).maybeSingle();
 if(memberError||!own)notFound();
 const {data:company,error:companyError}=await s.supabase.from('organizations').select('name').eq('id',org).eq('active',true).maybeSingle();
 if(companyError||!company)notFound();
 const isManager=MANAGERS.includes(own.role),isApprover=['owner','admin'].includes(own.role);
 const admin=createAdminSupabase();
 const [courses,assignments]=await Promise.all([
  admin.from('company_authored_courses').select('id,created_by,status,content,review_note,updated_at').eq('organization_id',org).order('updated_at',{ascending:false}).limit(300),
  admin.from('company_course_assignments').select('course_id,due_at').eq('organization_id',org).eq('user_id',s.user.id).is('revoked_at',null).limit(300)
 ]);
 if(courses.error||assignments.error)throw Error('COMPANY_COURSES_UNAVAILABLE');
 const assigned=new Map((assignments.data??[]).map(a=>[a.course_id,a]));
 const visible=(courses.data??[]).filter(c=>isManager?(c.status==='published'||c.created_by===s.user.id||isApprover):c.status==='published'&&assigned.has(c.id));
 const q=await searchParams;
 return <LocalizedContent><main className="wrap team-development-page gds-app team-governance">
  <header className="gx-heading"><p className="gx-eyebrow">{company.name} · Academia privada</p><h1>Cursos de tu empresa</h1></header>
  <p>Tu empresa puede preparar y publicar formación para sus equipos sin modificar los cursos oficiales de Garciloga. Solo miembros activos autorizados pueden acceder.</p>
  {q.error&&<p role="alert">No se pudo crear el curso. Comprueba el título y la descripción.</p>}
  {isManager&&<section className="card"><h2>Crear un curso nuevo</h2>
   <p>El curso nace como borrador. Antes de publicarse debe revisarlo otra persona con rol de administrador empresarial.</p>
   <form method="post" action="/api/teams/company-courses">
    <input type="hidden" name="action" value="create"/><input type="hidden" name="organization_id" value={org}/>
    <TextField label="Título" name="title" maxLength={120} minLength={3} placeholder="Atención al cliente · Nuestro proceso" isRequired />
    <TextArea label="Descripción" name="summary" maxLength={1200} minLength={20} placeholder="Qué aprenderá el equipo y cómo aplicarlo en su trabajo." isRequired rows={3} />
    <Button type="submit">Crear borrador</Button>
   </form>
  </section>}
  <section className="card"><h2>{isManager?'Cursos y revisiones':'Mis cursos asignados'}</h2>
   {visible.length?<ul className="team-stack-gap">{visible.map(c=>{
    const content=validateCompanyContent(c.content,true);if(!content)return null;
    const mine=assigned.get(c.id);
    return <li key={c.id}>
     <Link prefetch={false} href={`/teams/${org}/company-courses/${c.id}`}><strong>{content.title}</strong></Link>
     {' '}<span className="pill">{STATES[c.status]??c.status}</span>
     {c.created_by===s.user.id&&<span className="pill">Creado por mí</span>}
     {mine&&<p className="muted">Asignado · Fecha objetivo: {new Date(mine.due_at).toLocaleDateString('es-MX',{timeZone:'America/Mexico_City'})}</p>}
     {c.status==='changes_requested'&&c.created_by===s.user.id&&c.review_note&&<p role="status">{c.review_note}</p>}
    </li>;
   })}</ul>:<p>{isManager?'Todavía no hay cursos. Crea el primero para tu empresa.':'No tienes cursos empresariales asignados.'}</p>}
  </section>
  <p><Link className="btn secondary" href={`/teams/${org}/academy`}>Volver a la academia</Link></p>
 </main></LocalizedContent>;
}

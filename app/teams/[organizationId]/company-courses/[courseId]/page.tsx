import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {isUuid,workspaceEnabled} from '../../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {trainingPlanContext} from '../../../../../lib/training-plans-server';
import {companyCourseTeamOptions} from '../../../../../lib/company-course-teams-server';
import {validateCompanyContent,MAX_COMPANY_LESSONS} from '../../../../../lib/company-course-content';
import {ENROLLMENT_DONE,ENROLLMENT_ERRORS} from '../../../../../lib/course-enrollments';
import LocalizedContent from '../../../../components/localization/server';
import { Button, Checkbox, DatePicker, Select, TextArea, TextField } from "../../../../ui";
import "../../../../design-system/tokens.css";
import "../../../../design-system/app-components.css";
import "../../team-governance.css";
export const dynamic='force-dynamic';
export const metadata={title:'Curso de equipo | Garciloga',robots:{index:false,follow:false}};
const MANAGERS=['owner','admin','manager','supervisor'];
const LABELS:Record<string,string>={draft:'Borrador',in_review:'Pendiente de aprobación',changes_requested:'Solicitaron cambios',published:'Publicado'};
const ERRORS:Record<string,string>={
 INVALID_CONTENT:'Revisa el contenido y la duración de las lecciones. Los enlaces deben comenzar con https://.',
 FORBIDDEN_TARGET:'Una o más personas no forman parte del equipo que puedes gestionar.',
 FOUR_EYES:'No puedes aprobar tu propio curso. Debe revisarlo otro administrador de la empresa.',
 FORBIDDEN:'No tienes permiso para completar esta acción.',NO_LESSONS:'Guarda al menos una lección antes de enviarlo a revisión.',
 INVALID_TRANSITION:'El curso cambió de estado. Actualiza la página.',NOTE_REQUIRED:'La devolución necesita una explicación de al menos 20 caracteres.',
 INVALID_DUE:'La fecha objetivo debe estar entre hoy y un año.',INVALID_TARGETS:'Elige personas o un equipo válido.',
 COURSE_UNAVAILABLE:'El curso aún no está publicado.',UNKNOWN_TEAM:'Ese equipo no está disponible.',
 NO_TARGETS:'No hay personas asignables.',INVALID_LESSON:'La lección no está disponible.',SAVE_FAILED:'No se pudo guardar. Revisa los datos o inténtalo nuevamente.'
};
export default async function CompanyCourseDetail({params,searchParams}:{params:Promise<{organizationId:string;courseId:string}>;searchParams:Promise<{error?:string;done?:string;count?:string}>}){
 const {organizationId:org,courseId:id}=await params;
 if(!isUuid(org)||!isUuid(id)||!workspaceEnabled()||process.env.GARCILOGA_COMPANY_COURSES!=='1')notFound();
 const s=await workspaceUser();if(!s)redirect('/login');if(s.profile?.status!=='active')notFound();
 const {data:membership}=await s.supabase.from('organization_memberships').select('role').eq('organization_id',org).eq('user_id',s.user.id).eq('active',true).maybeSingle();
 if(!membership)notFound();
 const activeCompany=await s.supabase.from('organizations').select('id').eq('id',org).eq('active',true).maybeSingle();
 if(activeCompany.error||!activeCompany.data)notFound();
 const admin=createAdminSupabase();
 const {data:course,error}=await admin.from('company_authored_courses')
  .select('id,created_by,organization_id,status,review_note,content,published_at,open_enrollment')
  .eq('id',id).eq('organization_id',org).maybeSingle();
 if(error||!course)notFound();
 const content=validateCompanyContent(course.content,true);if(!content)notFound();
 const isManager=MANAGERS.includes(membership.role),approver=['owner','admin'].includes(membership.role),
  author=course.created_by===s.user.id;
 const [ownAssignment,ownEnrollment]=await Promise.all([
  admin.from('company_course_assignments').select('id,due_at').eq('organization_id',org).eq('course_id',id).eq('user_id',s.user.id).is('revoked_at',null).maybeSingle(),
  admin.from('company_course_enrollments').select('id').eq('organization_id',org).eq('course_id',id).eq('user_id',s.user.id).is('withdrawn_at',null).maybeSingle()]);
 if(ownAssignment.error||ownEnrollment.error)throw Error('COURSE_ASSIGNMENTS_UNAVAILABLE');
 const assignedToMe=course.status==='published'&&Boolean(ownAssignment.data),enrolledMe=course.status==='published'&&Boolean(ownEnrollment.data);
 const learning=assignedToMe||enrolledMe,canEnroll=course.status==='published'&&course.open_enrollment===true&&!learning;
 if(!(approver||author||isManager&&course.status==='published'||learning||canEnroll))notFound();
 const canOpen=isManager&&(author||approver);
 const edit=author&&['draft','changes_requested'].includes(course.status);
 const eligibleToAssign=isManager&&course.status==='published';
 const teamContext=eligibleToAssign?await trainingPlanContext(org):null;
 const people=teamContext?.people??[];
 const visibleIds=people.map(p=>p.user_id);
 const [teamOptions,assignmentQuery,readQuery]=await Promise.all([
  eligibleToAssign&&teamContext?companyCourseTeamOptions(teamContext,org):Promise.resolve([]),
  eligibleToAssign&&visibleIds.length?admin.from('company_course_assignments')
   .select('id,user_id,due_at').eq('organization_id',org).eq('course_id',id).in('user_id',visibleIds).is('revoked_at',null).limit(500):
    Promise.resolve({data:[],error:null}),
  assignedToMe?admin.from('company_course_lesson_reads').select('lesson_index').eq('assignment_id',ownAssignment.data!.id):
   enrolledMe?admin.from('company_course_own_reads').select('lesson_index').eq('organization_id',org).eq('user_id',s.user.id).eq('course_id',id):
   Promise.resolve({data:[],error:null})
 ]);
 if(assignmentQuery.error||readQuery.error)throw Error('COMPANY_COURSE_READ_FAILED');
 const managedIds=(assignmentQuery.data??[]).map(a=>a.id);
 const managedReadQuery=managedIds.length?await admin.from('company_course_lesson_reads').select('assignment_id,lesson_index').in('assignment_id',managedIds).limit(7000):{data:[],error:null};
 if(managedReadQuery.error)throw Error('COMPANY_COURSE_PROGRESS_UNAVAILABLE');
 const managedCounts=new Map<string,number>();
 for(const row of managedReadQuery.data??[])managedCounts.set(row.assignment_id,(managedCounts.get(row.assignment_id)??0)+1);
 const complete=new Set((readQuery.data??[]).map(r=>r.lesson_index));
 const progress=content.lessons.length?Math.round(complete.size*100/content.lessons.length):0;
 const q=await searchParams;
 const base='/teams/'+org+'/company-courses';
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance team-company-course">
  <header className="gx-heading"><p className="gx-eyebrow">Curso privado de empresa · {LABELS[course.status]??course.status}</p><h1>{content.title}</h1><p>{content.summary}</p></header>
  <nav className="team-governance-nav" aria-label="Navegación"><Link href={base}>Todos los cursos</Link></nav>
  {q.error&&<p role="alert">{ERRORS[q.error]??ENROLLMENT_ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}
  {q.done&&<p role="status">{ENROLLMENT_DONE[q.done]?ENROLLMENT_DONE[q.done]:q.done==='opened'?'El curso quedó abierto a inscripción.':q.done==='closed'?'Se cerró la inscripción. Quien ya estaba inscrito conserva su acceso.':q.done==='assigned'?`Curso asignado a ${q.count??'0'} personas.`:q.done==='progress'?'Avance actualizado.':q.done==='revoked'?'Asignación retirada.':q.done==='publish'?'Curso publicado para la empresa.':q.done==='submit'?'Enviado a revisión.':q.done==='reject'?'Se solicitaron cambios.':'Cambios guardados.'}</p>}
  {course.status==='published'&&(learning||canEnroll)&&<section className="card"><h2>Mi inscripción</h2>
   {assignedToMe?<p><span className="pill">Asignado por tu empresa</span></p>:<form method="post" action="/api/teams/company-courses" className="gds-stack-form">
    <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="course_id" value={id}/>
    <p>{canEnroll?'Este curso está abierto a inscripción. Inscríbete para leer sus lecciones y guardar tu avance.':'Te inscribiste por tu cuenta. Si te das de baja, tu avance se conserva; para volver, el curso debe seguir abierto a inscripción.'}</p>
    <Button type="submit" name="action" value={canEnroll?'enroll':'withdraw'} variant={canEnroll?'primary':'secondary'}>{canEnroll?'Inscribirme':'Darme de baja'}</Button>
   </form>}
  </section>}
  {canOpen&&<section className="card"><h2>Abierto a inscripción</h2>
   <p>{course.open_enrollment?'Encendido: cualquier persona activa de la empresa puede inscribirse cuando el curso esté publicado.':'Apagado: solo lo ve quien lo tiene asignado.'}</p>
   <form method="post" action="/api/teams/company-courses" className="gds-stack-form"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="course_id" value={id}/>
    <Button type="submit" variant="secondary" name="action" value={course.open_enrollment?'close':'open'}>{course.open_enrollment?'Cerrar la inscripción':'Abrir a inscripción'}</Button></form>
  </section>}
  {course.status==='changes_requested'&&author&&course.review_note&&<section className="card"><h2>Correcciones solicitadas</h2><p>{course.review_note}</p></section>}
  {edit&&<section className="card"><h2>Editar curso</h2>
   <p>Agrega hasta {MAX_COMPANY_LESSONS} lecciones. Texto y recursos HTTPS; los recursos externos pueden incluir videos. Guarda antes de enviarlo a revisión.</p>
   <form method="post" action="/api/teams/company-courses" className="gds-stack-form">
    <input type="hidden" name="action" value="save"/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="course_id" value={id}/>
    <TextField label="Título" name="title" maxLength={120} minLength={3} defaultValue={content.title} isRequired />
    <TextArea label="Objetivo y descripción" name="summary" maxLength={1200} minLength={20} defaultValue={content.summary} isRequired rows={4} />
    {Array.from({length:MAX_COMPANY_LESSONS},(_,i)=>{const lesson=content.lessons[i];return <fieldset key={i} className="team-lesson">
     <legend>Lección {i+1}{i===0?' · primera lección':''}</legend>
     <TextField label="Nombre" name="lesson_title" maxLength={160} placeholder="Ejemplo: cómo responder un ticket complejo" defaultValue={lesson?.title??''} />
     <TextArea label="Contenido" name="lesson_body" maxLength={8000} placeholder="Explica los pasos y ejemplos para el equipo." defaultValue={lesson?.body??''} rows={5} />
     <TextField label="Duración estimada (minutos)" name="lesson_minutes" defaultValue={String(lesson?.minutes??10)} inputMode="numeric" />
     <TextField label="Material o video externo, URL HTTPS (opcional)" name="lesson_url" maxLength={700} placeholder="https://..." defaultValue={lesson?.resourceUrl??''} />
    </fieldset>;})}
    <Button type="submit">Guardar borrador</Button>
   </form>
   {content.lessons.length>0&&<form method="post" action="/api/teams/company-courses" className="gds-stack-form">
    <input type="hidden" name="action" value="submit"/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="course_id" value={id}/>
    <Button variant="secondary" type="submit">Enviar curso a revisión empresarial</Button>
   </form>}
  </section>}
  {approver&&course.status==='in_review'&&<section className="card"><h2>Revisión empresarial</h2>
   <p>Solo un Owner o Admin de esta empresa, distinto del autor, puede aprobar y publicar el curso.</p>
   {!author&&<>
    <form method="post" action="/api/teams/company-courses" className="gds-stack-form">
     <input type="hidden" name="action" value="publish"/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="course_id" value={id}/>
     <Button type="submit">Aprobar y publicar para la empresa</Button>
    </form>
    <form method="post" action="/api/teams/company-courses" className="gds-stack-form">
     <input type="hidden" name="action" value="reject"/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="course_id" value={id}/>
     <TextArea label="Comentarios para el autor" name="note" maxLength={2000} minLength={20} isRequired rows={3} />
     <Button variant="secondary" type="submit">Solicitar correcciones</Button>
    </form></>}
   {author&&<p className="muted">Esperando aprobación de otro administrador.</p>}
  </section>}
  {['published','in_review','changes_requested'].includes(course.status)&&<section className="card"><h2>Contenido del curso</h2>
   {learning&&<p>Mi avance de lectura: <strong>{complete.size} de {content.lessons.length} lecciones · {progress}%</strong><progress value={complete.size} max={content.lessons.length||1}/></p>}
   <ol className="team-lesson-list">{content.lessons.map((lesson,i)=><li key={i}>
    <strong>{lesson.title}</strong> · {lesson.minutes} min
    {learning||isManager?<><p className="team-pre">{lesson.body}</p>
      {lesson.resourceUrl&&<p><a href={lesson.resourceUrl} target="_blank" rel="noopener noreferrer">Abrir material de la lección</a></p>}
      {learning&&<form method="post" action="/api/teams/company-courses">
       <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="course_id" value={id}/>{assignedToMe&&<input type="hidden" name="assignment_id" value={ownAssignment.data!.id}/>}<input type="hidden" name="lesson_index" value={i}/>
       <Button variant="secondary" type="submit" name="action" value={complete.has(i)?'unmark':'mark'}>{complete.has(i)?'Marcar como pendiente':'Marcar como leída'}</Button>
      </form>}</>:<p className="muted">Inscríbete para leer esta lección.</p>}
   </li>)}</ol>
   <p className="muted">El avance acredita lectura, no califica habilidades ni emite certificaciones.</p>
  </section>}
  {eligibleToAssign&&<section className="card"><h2>Asignar al equipo</h2>
   <p>Selecciona a tus colaboradores autorizados o un equipo completo. Garciloga verifica los permisos de cada integrante antes de asignar.</p>
   <form method="post" action="/api/teams/company-courses" className="gds-stack-form">
    <input type="hidden" name="action" value="assign"/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="course_id" value={id}/>
    <DatePicker label="Fecha objetivo" name="due_date" mark="required" />
    <Select label="Equipo completo (opcional)" name="team_id" defaultValue="" options={[{ id: "", label: "Sin equipo" }, ...teamOptions.map((t) => ({ id: String(t.id), label: String(t.name) }))]} />
    <fieldset><legend>Colaboradores (opcional si eliges un equipo)</legend>
     {people.length?people.map(p=><Checkbox key={p.user_id} name="target" value={String(p.user_id)}>{p.name}</Checkbox>):<p className="gds-empty-inline">No hay colaboradores gestionables.</p>}
    </fieldset>
    <Button type="submit">Asignar curso</Button>
   </form>
   <h3>Asignaciones visibles · {(assignmentQuery.data??[]).length}</h3>
   {(assignmentQuery.data??[]).length?<ul className="team-item-list">{(assignmentQuery.data??[]).map(a=><li key={a.id}>
    {teamContext?.names.get(a.user_id)??'Colaborador'} · {managedCounts.get(a.id)??0} de {content.lessons.length} lecciones leídas · fecha objetivo {new Date(a.due_at).toLocaleDateString('es-MX',{timeZone:'America/Mexico_City'})}
    <form method="post" action="/api/teams/company-courses" className="team-inline-form">
     <input type="hidden" name="action" value="revoke"/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="course_id" value={id}/><input type="hidden" name="assignment_id" value={a.id}/>
     <Button variant="secondary" type="submit">Retirar</Button>
    </form>
   </li>)}</ul>:<p className="gds-empty-inline">Aún no hay asignaciones visibles.</p>}
  </section>}
 </main></LocalizedContent>;
}

import LineIcon from '../components/line-icon';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../components/localization/server';
import {translatedMetadata} from '../../lib/localization/metadata';
import {workspaceUser} from '../../lib/workspace-server';
import {totalMinutes} from '../../lib/course-editorial';
import {courseProgress,publishedCoursesEnabled} from '../../lib/published-courses';
import {listPublishedCourses} from '../../lib/published-courses-server';
import {courseAssignmentsEnabled} from '../../lib/course-assignments';
import LearnSwitcher from '../components/learn-switcher';
import {Button} from '../ui';
import styles from './published-learning.module.css';
const fmt=(iso:string)=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(new Date(iso));
export const dynamic='force-dynamic';
export async function generateMetadata(){return translatedMetadata({title:'Cursos publicados',robots:{index:false,follow:false}});}

/** AC-07 · Catálogo de cursos aprobados y publicados por el equipo académico (versión vigente). */
export default async function PublishedCourses(){
 if(!publishedCoursesEnabled())notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const courses=await listPublishedCourses();
 const reads=courses?.length?await session.supabase.from('course_lesson_reads').select('version_id,module_index,lesson_index').eq('user_id',session.user.id).in('version_id',courses.map(c=>c.versionId)):null;
 // Own assignments only (RLS); a failed read hides the badge instead of inventing one.
 const assigned=courses?.length&&courseAssignmentsEnabled()?await session.supabase.from('organization_course_assignments').select('course_id,due_at').eq('user_id',session.user.id).is('revoked_at',null):null;
 const dueByCourse=new Map<string,string>();for(const a of assigned?.error?[]:assigned?.data??[]){const prev=dueByCourse.get(a.course_id);if(!prev||a.due_at<prev)dueByCourse.set(a.course_id,a.due_at);}
 const ordered=courses?[...courses].sort((a,b)=>Number(dueByCourse.has(b.courseId))-Number(dueByCourse.has(a.courseId))):null;
 return <LocalizedContent><main className={`wrap published-courses ${styles.catalog}`} data-hz-clean="secciones"><LearnSwitcher current="courses"/>
  <header className="ox23-academy-hero" data-hz-head aria-label="Biblioteca de aprendizaje">
   <div className="ox23-academy-copy"><header className="gx-heading"><p className="gx-eyebrow">ACADEMIA · BIBLIOTECA PROFESIONAL</p><h1>Cursos publicados</h1></header>
    <p className="oxp-summary">Aprende a tu ritmo con contenido aprobado. Tu siguiente lección está a un clic.</p>
    <details className="oxp-intro"><summary>Privacidad y alcance de los cursos</summary><p>Tu avance de lectura es privado. Los cursos son revisados y aprobados por el equipo académico. Leer no acredita competencias ni emite certificados.</p></details>
   </div>
   <aside className="ox23-academy-overview" aria-label="Cursos disponibles"><LineIcon kind="learning" size={24}/><span>DISPONIBLES</span><strong>{courses===null?'—':courses.length}</strong><p>Cursos publicados y aprobados para explorar</p></aside>
  </header>
  {(!courses||reads?.error)&&<p role="alert">No pudimos cargar los cursos. Inténtalo de nuevo.</p>}
  {courses&&!courses.length&&<div className="published-courses-empty oxp-empty" role="status"><LineIcon kind="course" size={24}/><strong>Sin cursos publicados</strong><p>Cuando el equipo académico publique contenido aprobado, aparecerá aquí.</p></div>}
  {ordered&&!reads?.error&&<div className="grid grid2 published-courses-list">{ordered.map(c=>{
   const p=courseProgress(c.content,(reads?.data??[]).filter(r=>r.version_id===c.versionId).map(r=>({module:r.module_index,lesson:r.lesson_index})));
   const due=dueByCourse.get(c.courseId);
   return <article className="card published-course-card" key={c.slug} data-assigned={due?'true':undefined}>
    <div className="garciloga-course-art" aria-hidden="true"><LineIcon kind="learning"/></div>
    {due&&<span className="pill published-course-assigned">Asignado por tu organización · fecha objetivo {fmt(due)}</span>}
    <h2>{c.content.title}</h2><p className="muted">{c.content.audience}</p><details className="oxp-disclosure"><summary>Acerca de este curso</summary><p>{c.content.summary}</p></details>
    <p className="published-course-meta">{c.content.modules.length} módulos · {p.total} lecciones · {totalMinutes(c.content)} min</p>
    <p className="published-course-progress" data-percent={p.percent}><progress max={100} value={p.percent} aria-label={'Avance de lectura de '+c.content.title}/> {p.read} de {p.total} lecciones leídas</p>
    <Button href={'/courses/'+c.slug+(p.next&&p.read?'?m='+p.next.module+'&l='+p.next.lesson:'')}>{p.read===0?'Empezar':p.next?'Continuar':'Repasar'}</Button>
   </article>;})}</div>}
  <p><Button variant="secondary" href="/inicio">Volver a Mi Garciloga</Button></p>
 </main></LocalizedContent>;
}

import LineIcon from '../components/line-icon';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../components/localization/server';
import {translatedMetadata} from '../../lib/localization/metadata';
import {workspaceUser} from '../../lib/workspace-server';
import {totalMinutes} from '../../lib/course-editorial';
import {courseProgress,publishedCoursesEnabled} from '../../lib/published-courses';
import {listPublishedCourses} from '../../lib/published-courses-server';
import {ENROLLMENT_DONE,ENROLLMENT_ERRORS,enrollmentView} from '../../lib/course-enrollments';
import {loadEnrollments} from '../../lib/course-enrollments-server';
import LearnSwitcher from '../components/learn-switcher';
import {Button} from '../ui';
import styles from './published-learning.module.css';
const fmt=(iso:string)=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(new Date(iso));
export const dynamic='force-dynamic';
export async function generateMetadata(){return translatedMetadata({title:'Cursos publicados',robots:{index:false,follow:false}});}

/** AC-07 · Catálogo de cursos aprobados y publicados por el equipo académico (versión vigente). */
export default async function PublishedCourses({searchParams}:{searchParams:Promise<{error?:string;done?:string}>}){
 if(!publishedCoursesEnabled())notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const courses=await listPublishedCourses();
 const reads=courses?.length?await session.supabase.from('course_lesson_reads').select('version_id,module_index,lesson_index').eq('user_id',session.user.id).in('version_id',courses.map(c=>c.versionId)):null;
 // Asignaciones e inscripciones propias; si la lectura falla no se inventa un estado ni se ofrece inscribirse.
 const mineData=courses?await loadEnrollments(session.user.id,courses.map(c=>c.courseId)):null;
 const cards=courses&&!reads?.error?courses.map(c=>{
  const p=courseProgress(c.content,(reads?.data??[]).filter(r=>r.version_id===c.versionId).map(r=>({module:r.module_index,lesson:r.lesson_index})));
  const due=mineData?.dueByCourse.get(c.courseId);
  const view=enrollmentView({assigned:Boolean(due),enrolled:Boolean(mineData?.enrolled.has(c.courseId)),everEnrolled:Boolean(mineData?.ever.has(c.courseId)),read:p.read});
  return {c,p,due,view};
 }):null;
 const mine=cards?.filter(x=>x.view.mine).sort((a,b)=>Number(Boolean(b.due))-Number(Boolean(a.due)))??[],rest=cards?.filter(x=>!x.view.mine)??[];
 const q=await searchParams;
 const card=({c,p,due,view}:NonNullable<typeof cards>[number])=><article className="card published-course-card" key={c.slug} data-assigned={due?'true':undefined}>
    <div className="garciloga-course-art" aria-hidden="true"><LineIcon kind="learning"/></div>
    {due&&<span className="pill published-course-assigned">Asignado por tu empresa · fecha objetivo {fmt(due)}</span>}
    {view.badge==='enrolled'&&<span className="pill">Inscrito</span>}
    <h3>{c.content.title}</h3><p className="muted">{c.content.audience}</p><details className="oxp-disclosure"><summary>Acerca de este curso</summary><p>{c.content.summary}</p></details>
    <p className="published-course-meta">{c.content.modules.length} módulos · {p.total} lecciones · {totalMinutes(c.content)} min</p>
    <p className="published-course-progress" data-percent={p.percent}><progress max={100} value={p.percent} aria-label={'Avance de lectura de '+c.content.title}/> {p.read} de {p.total} lecciones leídas</p>
    <div className={styles.actions}>
     <Button variant={view.action==='enroll'?'secondary':'primary'} href={'/courses/'+c.slug+(p.next&&p.read?'?m='+p.next.module+'&l='+p.next.lesson:'')}>{p.read===0?(view.action==='enroll'?'Ver curso':'Empezar'):p.next?'Continuar':'Repasar'}</Button>
     {mineData&&view.action&&<form method="post" action="/api/courses/enroll"><input type="hidden" name="slug" value={c.slug}/>
      <Button type="submit" name="action" value={view.action} variant={view.action==='enroll'?'primary':'ghost'} aria-label={(view.action==='enroll'?'Inscribirme en ':'Darme de baja de ')+c.content.title}>{view.action==='enroll'?'Inscribirme':'Darme de baja'}</Button></form>}
    </div>
   </article>;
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
  {courses&&!mineData&&<p role="alert">No pudimos cargar tus inscripciones. Puedes seguir leyendo; vuelve a intentarlo más tarde.</p>}
  {q.error&&<p role="alert">{ENROLLMENT_ERRORS[q.error]??ENROLLMENT_ERRORS.ENROLLMENT_FAILED}</p>}{q.done&&ENROLLMENT_DONE[q.done]&&<p role="status">{ENROLLMENT_DONE[q.done]}</p>}
  {cards&&cards.length>0&&<section aria-labelledby="mis-cursos" className={styles.group}><h2 id="mis-cursos">Mis cursos</h2>
   {mine.length?<div className="grid grid2 published-courses-list">{mine.map(card)}</div>:<p className="muted">Aún no tienes cursos. Pulsa «Inscribirme» en el que te interese y aparecerá aquí.</p>}</section>}
  {rest.length>0&&<section aria-labelledby="otros-cursos" className={styles.group}><h2 id="otros-cursos">Disponibles para ti</h2>
   <div className="grid grid2 published-courses-list">{rest.map(card)}</div></section>}
  {mine.some(x=>x.view.action==='withdraw')&&<p className="muted">Al darte de baja conservas tu avance; si te inscribes de nuevo, continúas donde ibas.</p>}
  <p><Button variant="secondary" href="/inicio">Volver a Mi Garciloga</Button></p>
 </main></LocalizedContent>;
}

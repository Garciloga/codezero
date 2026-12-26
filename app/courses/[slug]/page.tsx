import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../components/localization/server';
import {translatedMetadata} from '../../../lib/localization/metadata';
import {workspaceUser} from '../../../lib/workspace-server';
import {totalMinutes} from '../../../lib/course-editorial';
import {courseProgress,isSlug,lessonExists,lessonKey,parseLessonRef,publishedCoursesEnabled} from '../../../lib/published-courses';
import {getPublishedCourse} from '../../../lib/published-courses-server';
import {unmetPrerequisites} from '../../../lib/course-prerequisites';
import {publishedCourseRouteMap} from '../../../lib/learning-route-map';
import LearningRouteMapDisclosure from '../../components/learning-route-map-disclosure';
import {ENROLLMENT_DONE,ENROLLMENT_ERRORS,enrollmentView} from '../../../lib/course-enrollments';
import {loadEnrollments} from '../../../lib/course-enrollments-server';
import {Button} from '../../ui';
import styles from '../published-learning.module.css';
export const dynamic='force-dynamic';
export async function generateMetadata(){return translatedMetadata({title:'Curso',robots:{index:false,follow:false}});}
const ERRORS:Record<string,string>={PREREQUISITES_REQUIRED:'Completa primero las lecturas requeridas de esta versión.',COURSE_UNAVAILABLE:'Este curso cambió de versión o dejó de estar publicado. Recarga la página.',LESSON_NOT_FOUND:'La lección ya no existe en esta versión.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};

/** AC-07 · Lectura de un curso publicado: índice de módulos, lección actual y avance propio. */
export default async function PublishedCourse({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{m?:string;l?:string;error?:string;done?:string}>}){
 if(!publishedCoursesEnabled())notFound();
 const {slug}=await params;if(!isSlug(slug))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams,course=await getPublishedCourse(slug);
 if(course===undefined)return <LocalizedContent><main className="wrap"><header className="gx-heading"><h1>Curso</h1></header><p role="alert">No pudimos cargar el curso. Inténtalo de nuevo.</p></main></LocalizedContent>;
 if(!course)notFound();
 const reads=await session.supabase.from('course_lesson_reads').select('module_index,lesson_index').eq('user_id',session.user.id).eq('version_id',course.versionId);
 const readRefs=(reads.data??[]).map(r=>({module:r.module_index,lesson:r.lesson_index})),done=new Set(readRefs.filter(r=>!unmetPrerequisites(course.content,r,readRefs).length).map(lessonKey));
 const progress=courseProgress(course.content,readRefs);
 const own=await loadEnrollments(session.user.id,[course.courseId]);
 const enrollment=own&&enrollmentView({assigned:own.dueByCourse.has(course.courseId),enrolled:own.enrolled.has(course.courseId),everEnrolled:own.ever.has(course.courseId),read:progress.read});
 const requested=parseLessonRef(q.m,q.l),current=requested&&lessonExists(course.content,requested)?requested:progress.next??{module:0,lesson:0};
 const missing=unmetPrerequisites(course.content,current,readRefs);
 const lesson=course.content.modules[current.module].lessons[current.lesson],isRead=done.has(lessonKey(current));
 const flat=course.content.modules.flatMap((m,mi)=>m.lessons.map((_,li)=>({module:mi,lesson:li}))),pos=flat.findIndex(r=>lessonKey(r)===lessonKey(current));
 const prev=flat[pos-1],next=flat[pos+1],href=(r:{module:number;lesson:number})=>'/courses/'+slug+'?m='+r.module+'&l='+r.lesson;
 return <LocalizedContent><main className={`wrap published-course ${styles.reader}`} data-hz-clean="secciones">
  <p><Button variant="ghost" href="/courses">← Cursos publicados</Button></p>
  <header className="published-course-header"><header className="gx-heading"><p className="gx-eyebrow">Versión {course.version}</p><h1>{course.content.title}</h1></header><p className="muted">{course.content.audience}</p><p>{course.content.summary}</p>
   <p className="published-course-meta">{totalMinutes(course.content)} min en total</p>
   {reads.error?<p className="published-course-progress" role="status">Avance no disponible</p>:<p className="published-course-progress" data-percent={progress.percent}><progress max={100} value={progress.percent} aria-label="Avance de lectura"/> {progress.read} de {progress.total} lecciones leídas</p>}
   {enrollment&&<div className={styles.enrollment}>{enrollment.badge==='assigned'?<span className="pill">Asignado por tu empresa</span>:<>{enrollment.badge==='enrolled'&&<span className="pill">Inscrito</span>}
    <form method="post" action="/api/courses/enroll"><input type="hidden" name="slug" value={slug}/><input type="hidden" name="from" value="course"/>
     <Button type="submit" name="action" value={enrollment.action!} variant={enrollment.action==='enroll'?'primary':'ghost'}>{enrollment.action==='enroll'?'Inscribirme':'Darme de baja'}</Button></form>
    <span className="muted">{enrollment.action==='enroll'?'Puedes leerlo sin inscribirte; al hacerlo lo guardas en «Mis cursos».':'Si te das de baja, tu avance se conserva.'}</span></>}</div>}</header>
  {reads.error&&<p role="alert">No pudimos cargar tu avance. Lo que ves puede no incluir tus lecturas.</p>}
  {q.error&&<p role="alert">{ERRORS[q.error]??ENROLLMENT_ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">{ENROLLMENT_DONE[q.done]??(q.done==='read'?'Lección marcada como leída.':'Lección marcada como pendiente.')}</p>}
  <LearningRouteMapDisclosure map={publishedCourseRouteMap(course.content,slug,reads.error?null:readRefs)}/>
  <div className="published-course-layout">
   <details className="learning-outline" open><summary>Índice del curso</summary>
   <nav className="published-course-index" aria-label="Índice del curso"><ol>{course.content.modules.map((m,mi)=><li key={mi}><h2>{m.title}</h2><ol>{m.lessons.map((l,li)=>{const r={module:mi,lesson:li},active=lessonKey(r)===lessonKey(current);
    return <li key={li} data-read={done.has(lessonKey(r))?'true':undefined}><Link prefetch={false} href={href(r)} aria-current={active?'page':undefined}>{l.title}</Link> <span className="muted">· {l.minutes} min{done.has(lessonKey(r))?' · leída':''}</span></li>;})}</ol></li>)}</ol></nav></details>
   <article className="card published-course-lesson" aria-labelledby="lesson-title">
    <p className="muted">Módulo {current.module+1} · {course.content.modules[current.module].title}</p>
    <h2 id="lesson-title">{lesson.title}</h2><p className="muted">{lesson.minutes} min</p>
    {missing.length?<section aria-label="Prerrequisitos de lectura"><p>Completa primero las lecturas requeridas de esta versión.</p><ul>{missing.map(r=><li key={lessonKey(r)}><Link prefetch={false} href={href(r)}>{course.content.modules[r.module].lessons[r.lesson].title}</Link></li>)}</ul></section>:<>
    <div className="published-course-body">{lesson.body.split(/\n{2,}/).map((para,i)=><p key={i}>{para}</p>)}</div>
    <form method="post" action="/api/courses/read"><input type="hidden" name="slug" value={slug}/><input type="hidden" name="version_id" value={course.versionId}/>
     <input type="hidden" name="module" value={current.module}/><input type="hidden" name="lesson" value={current.lesson}/>
     <Button type="submit" variant={isRead?'secondary':'primary'} name="action" value={isRead?'unread':'read'}>{isRead?'Marcar como pendiente':'Marcar como leída'}</Button></form></>}
    <nav className="published-course-pager" aria-label="Lecciones">{prev&&<Button variant="secondary" href={href(prev)}>Anterior</Button>}{next&&<Button href={href(next)}>Siguiente</Button>}</nav>
   </article>
  </div>
 </main></LocalizedContent>;
}

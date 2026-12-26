import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {courseEditorEnabled,editorialSession} from '../../../../lib/course-editorial-access';
import {STATE_LABELS,isCourseState} from '../../../../lib/course-editorial';
import { Button, TextField } from "../../../ui";
export const dynamic='force-dynamic';
const ERRORS:Record<string,string>={INVALID_SLUG:'Usa de 3 a 60 letras minúsculas, números y guiones.',SLUG_TAKEN:'Ya existe un curso con ese identificador.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};

/** AC-07 · Cola editorial: lo que espera revisión primero, luego todos los cursos. */
export default async function CourseQueue({searchParams}:{searchParams:Promise<{error?:string}>}){
 if(!courseEditorEnabled())notFound();
 const s=await editorialSession();if(!s)redirect('/internal');
 const {error:problem}=await searchParams;
 const [courses,versions]=await Promise.all([
  s.admin.from('course_drafts').select('id,slug,created_at').is('archived_at',null).order('created_at',{ascending:false}).limit(200),
  s.admin.from('course_draft_versions').select('id,course_id,version,state,updated_at,content->>title').neq('state','superseded').order('version',{ascending:false}).limit(1000),
 ]);
 if(courses.error||versions.error)throw Error('COURSE_EDITORIAL_UNAVAILABLE');
 type V={id:string;course_id:string;version:number;state:string;updated_at:string;title:string|null};
 const rows=(versions.data??[]) as unknown as V[];
 const latest=new Map<string,V>();for(const v of rows)if(!latest.has(v.course_id))latest.set(v.course_id,v);
 const published=new Map(rows.filter(v=>v.state==='published').map(v=>[v.course_id,v]));
 const queue=rows.filter(v=>v.state==='in_review').sort((a,b)=>a.updated_at.localeCompare(b.updated_at));
 const slug=new Map((courses.data??[]).map(c=>[c.id,c.slug]));
 const label=(state:string)=>isCourseState(state)?STATE_LABELS[state]:state;
 const canEdit=s.access.permissions.has('academic.edit');
 return <LocalizedContent><main className="wrap academic-editor-page">
  <header className="gx-heading"><p className="gx-eyebrow">Administración de Garciloga · Calidad académica</p><h1>Editor de cursos</h1></header>
  <p>Cada curso pasa por borrador, revisión y aprobación antes de publicarse. Quien escribe una versión no puede aprobarla. Publicar aquí aún no muestra el curso a alumnos.</p>
  {problem&&<p role="alert">{ERRORS[problem]??ERRORS.SAVE_FAILED}</p>}
  <section className="card"><h2>Cola editorial · {queue.length}</h2>
   {queue.length?<ol>{queue.map(v=><li key={v.id}><Link prefetch={false} href={'/internal/academic/courses/'+v.course_id}>{v.title||slug.get(v.course_id)}</Link> · versión {v.version} · en revisión desde {v.updated_at.slice(0,10)}</li>)}</ol>:<p className="gds-empty-inline">No hay versiones esperando revisión.</p>}
  </section>
  {canEdit&&<section className="card"><h2>Nuevo curso</h2><form method="post" action="/api/internal/academic/courses"><input type="hidden" name="action" value="create"/>
   <TextField label="Identificador" name="slug" maxLength={60} minLength={3} placeholder="onboarding-clientes" isRequired /> <Button type="submit">Crear borrador</Button></form></section>}
  <section className="card"><h2>Cursos · {(courses.data??[]).length}</h2>
   {(courses.data??[]).length?<div style={{overflowX:'auto'}}><table><thead><tr><th scope="col">Curso</th><th scope="col">Versión en curso</th><th scope="col">Publicada</th></tr></thead><tbody>
    {(courses.data??[]).map(c=>{const l=latest.get(c.id),p=published.get(c.id);return <tr key={c.id}><td><Link prefetch={false} href={'/internal/academic/courses/'+c.id}>{l?.title||c.slug}</Link></td><td>{l&&l.state!=='published'?`v${l.version} · ${label(l.state)}`:'—'}</td><td>{p?`v${p.version}`:'—'}</td></tr>;})}
   </tbody></table></div>:<p className="gds-empty-inline">Aún no hay cursos.</p>}
  </section>
  <p><Link className="btn secondary" href="/internal">Centro interno</Link></p>
 </main></LocalizedContent>;
}

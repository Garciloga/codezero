import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../components/localization/server';
import {courseEditorEnabled,editorialSession} from '../../../../../lib/course-editorial-access';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {ACTION_LABELS,EMPTY_COURSE,LIMITS,STATE_LABELS,availableActions,isCourseState,moduleToForm,parseCourseContent,totalMinutes,type CourseContent} from '../../../../../lib/course-editorial';
import {prerequisitesToForm} from '../../../../../lib/course-prerequisites';
import { Button, TextArea, TextField } from "../../../../ui";
export const dynamic='force-dynamic';
const ERRORS:Record<string,string>={
 INVALID_CONTENT:'Revisa los prerrequisitos (referencias válidas a lecciones anteriores, sin duplicados) y el contenido: título (3+), resumen (20+), público, al menos un módulo con una lección «## Título | minutos» y su texto (20+).',
 STALE_CONTENT:'Otra persona guardó cambios. Recarga antes de guardar para no perderlos.',STALE_STATE:'La versión cambió de estado mientras la veías. Recarga la página.',
 FOUR_EYES:'Escribiste en esta versión: otra persona debe revisarla, aprobarla o publicarla.',NOTE_REQUIRED:'Explica los cambios solicitados (20 caracteres o más).',
 LOCKED_FOR_REVIEW:'La versión está en revisión o aprobada; no se puede editar.',REOPEN_REQUIRED:'Reabre la versión para editarla.',INVALID_TRANSITION:'Esa acción no aplica al estado actual.',
 FORBIDDEN:'No tienes permiso para esta acción.',NOT_FOUND:'No encontramos el curso.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};
const DONE:Record<string,string>={submit:'Versión enviada a revisión.',approve:'Versión aprobada.',request_changes:'Cambios solicitados al autor.',reopen:'Versión reabierta para editar.',publish:'Versión publicada; la anterior quedó como reemplazada.'};

/** AC-07 · Editor de un curso: borrador editable, acciones según permiso y estado, historial auditado. */
export default async function CourseEditor({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!courseEditorEnabled())notFound();
 const s=await editorialSession();if(!s)redirect('/internal');
 const {id}=await params,q=await searchParams;if(!isUuid(id))notFound();
 const [course,versions]=await Promise.all([
  s.admin.from('course_drafts').select('id,slug,archived_at').eq('id',id).maybeSingle(),
  s.admin.from('course_draft_versions').select('id,version,state,content,content_hash,updated_at').eq('course_id',id).order('version',{ascending:false}).limit(50),
 ]);
 if(course.error||versions.error)throw Error('COURSE_EDITORIAL_UNAVAILABLE');
 if(!course.data||course.data.archived_at)notFound();
 const list=versions.data??[];
 const open=list.find(v=>['draft','in_review','changes_requested','approved'].includes(v.state))??null;
 const published=list.find(v=>v.state==='published')??null;
 const ids=list.map(v=>v.id);
 const events=ids.length?await s.admin.from('course_editorial_events').select('id,version_id,actor_id,action,note,created_at').in('version_id',ids).order('created_at',{ascending:false}).limit(200):{data:[],error:null};
 if(events.error)throw Error('COURSE_EDITORIAL_UNAVAILABLE');
 const allEvents=events.data??[];
 const actors=[...new Set(allEvents.map(e=>e.actor_id))];
 const names=actors.length?(await s.admin.from('profiles').select('id,full_name').in('id',actors)).data??[]:[];
 const people=new Map(names.map(p=>[p.id,p.full_name||'Persona del equipo']));
 // Same four-eyes rule as the database: anyone who wrote in the open version cannot approve it.
 const isContributor=Boolean(open&&allEvents.some(e=>e.version_id===open.id&&e.actor_id===s.user.id&&(e.action==='create'||e.action==='save')));
 const state=open&&isCourseState(open.state)?open.state:null;
 const actions=state?availableActions(state,s.access.permissions,isContributor):[];
 const base:CourseContent=parseCourseContent(open?.content)??parseCourseContent(published?.content)??EMPTY_COURSE;
 const editable=s.access.permissions.has('academic.edit')&&(!open||open.state==='draft');
 const slots=[...base.modules,{title:'',lessons:[]}].slice(0,LIMITS.modules);
 return <LocalizedContent><main className="wrap academic-editor-page">
  <header className="gx-heading"><p className="gx-eyebrow">Editor de cursos</p><h1>{base.title||course.data.slug}</h1></header>
  <p>{open?`Versión ${open.version} · ${STATE_LABELS[state!]}`:'Sin versión en curso.'}{published?` · Publicada: v${published.version}`:''}{base.modules.length&&base.title?` · ${totalMinutes(base)} min`:''}</p>
  {q.error&&<p role="alert">{ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}
  {(q.saved||q.created||q.done)&&<p role="status">{q.done?DONE[q.done]??'Listo.':q.created?'Curso creado. Escribe su primer borrador.':'Borrador guardado.'}</p>}
  {editable?<form className="card" method="post" action="/api/internal/academic/courses">
   <h2>{open?'Editar borrador':published?'Nueva versión a partir de la publicada':'Primer borrador'}</h2>
   <input type="hidden" name="action" value="save"/><input type="hidden" name="course_id" value={id}/><input type="hidden" name="expected_hash" value={open?.content_hash??''}/>
   <TextField label="Título" name="title" maxLength={LIMITS.title} minLength={3} defaultValue={base.title} isRequired />
   <TextArea label="Resumen" name="summary" maxLength={LIMITS.summary} minLength={20} defaultValue={base.summary} isRequired rows={3} />
   <TextField label="Público y requisitos" name="audience" maxLength={LIMITS.audience} minLength={3} defaultValue={base.audience} isRequired />
   <TextArea label="Prerrequisitos de lectura" name="prerequisites" maxLength={30000} defaultValue={prerequisitesToForm(base.prerequisites)} rows={4} />
   <p id="prerequisites-help" className="muted">{'Una regla por línea: 1.2 <- 1.1 exige leer la primera lección antes de la segunda. Usa solo lecciones anteriores de esta versión. La lectura no acredita competencias. Déjalo vacío para no exigir prerrequisitos.'}</p>
   <p className="muted">En cada módulo, empieza cada lección con una línea «## Título de la lección | minutos» y escribe el contenido debajo. Deja un módulo vacío para no usarlo.</p>
   {slots.map((m,i)=><fieldset key={i}><legend>Módulo {i+1}</legend>
    <TextField label="Título del módulo" name="module_title" maxLength={LIMITS.lessonTitle} defaultValue={m.title} />
    <TextArea label="Lecciones" name="module_body" defaultValue={moduleToForm(m)} rows={8} /></fieldset>)}
   <Button type="submit">Guardar borrador</Button>
  </form>:open&&<section className="card"><h2>Contenido de la versión {open.version}</h2><p>{base.summary}</p><p className="muted">{base.audience}</p>
   {base.modules.map((m,i)=><details key={i}><summary>{m.title} · {m.lessons.length} lecciones</summary>{m.lessons.map((l,j)=><article key={j}><h3>{l.title} · {l.minutes} min</h3><p style={{whiteSpace:'pre-wrap'}}>{l.body}</p></article>)}</details>)}</section>}
  {!editable&&Boolean(base.prerequisites?.length)&&<section className="card"><h2>Prerrequisitos de lectura</h2><pre style={{whiteSpace:'pre-wrap'}}>{prerequisitesToForm(base.prerequisites)}</pre></section>}
  {open&&actions.length>0&&<section className="card"><h2>Acciones</h2>{actions.map(a=><form key={a} method="post" action="/api/internal/academic/courses" style={{marginBottom:12}}>
   <input type="hidden" name="action" value={a}/><input type="hidden" name="course_id" value={id}/><input type="hidden" name="version_id" value={open.id}/><input type="hidden" name="expected" value={open.state}/>
   {(a==='request_changes'||a==='approve')&&<label>{a==='request_changes'?'Qué debe cambiar':'Comentario (opcional)'}<textarea name="note" rows={3} minLength={a==='request_changes'?20:0} maxLength={4000} required={a==='request_changes'}/></label>}
   <button className={a==='request_changes'||a==='reopen'?'btn secondary':'btn'}>{ACTION_LABELS[a]}</button></form>)}</section>}
  {open&&isContributor&&['in_review','approved'].includes(open.state)&&<p className="muted">Escribiste en esta versión: otra persona con permiso de aprobación debe revisarla.</p>}
  <section className="card"><h2>Historial</h2>{allEvents.length?<ol>{allEvents.map(e=><li key={e.id}>{e.created_at.slice(0,16).replace('T',' ')} · {people.get(e.actor_id)??'Persona del equipo'} · {e.action==='save'?'Guardó':e.action==='create'?'Creó la versión':ACTION_LABELS[e.action as keyof typeof ACTION_LABELS]??e.action}{e.note?`: ${e.note}`:''}</li>)}</ol>:<p className="gds-empty-inline">Sin movimientos todavía.</p>}
   <p className="muted">Versiones: {list.map(v=>`v${v.version} ${isCourseState(v.state)?STATE_LABELS[v.state]:v.state}`).join(' · ')||'ninguna'}</p></section>
  <p><Link className="btn secondary" href="/internal/academic/courses">Volver a la cola editorial</Link></p>
 </main></LocalizedContent>;
}

import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {editorialSession} from '../../../../lib/course-editorial-access';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {STATE_LABELS,participationEvidence,workshopTransition,workshopsEnabled,type WorkshopState} from '../../../../lib/workshops';
export const dynamic='force-dynamic';
const ERRORS:Record<string,string>={INVALID_WORKSHOP:'Revisa los datos: identificador, título (3+), descripción y ejercicio (20+), fecha futura, duración 15–480, cupo 1–500, enlaces https y recursos «Etiqueta | https://…».',SLUG_TAKEN:'Ya existe un taller con ese identificador.',INVALID_TRANSITION:'Esa acción no aplica al estado actual.',STALE_STATE:'El taller cambió de estado mientras lo veías. Recarga la página.',FORBIDDEN:'Solo la persona facilitadora o el dueño confirman asistencia.',SELF_CONFIRMATION:'Nadie puede confirmar su propia asistencia.',NOT_STARTED:'La asistencia se confirma cuando empieza el taller.',NOT_REGISTERED:'Esa persona no está inscrita.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};
const ACTIONS={publish:'Publicar',cancel:'Cancelar taller',close:'Cerrar taller'} as const;
const EVIDENCE={none:'—',registered:'Inscrito',partial:'Parcial',complete:'Completa'} as const;

/** AC-08 · Gestión interna de talleres y confirmación de asistencia. */
export default async function WorkshopAdmin({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 if(!workshopsEnabled())notFound();
 const s=await editorialSession('academic.view',workshopsEnabled());if(!s)redirect('/internal');
 const q=await searchParams,selected=isUuid(q.w)?q.w:null,canEdit=s.access.permissions.has('academic.edit');
 const list=await s.admin.from('workshops').select('id,slug,title,starts_at,duration_minutes,capacity,state,facilitator_id').order('starts_at',{ascending:false}).limit(100);
 if(list.error)throw Error('WORKSHOPS_UNAVAILABLE');
 const counts=await s.admin.from('workshop_participants').select('workshop_id').is('cancelled_at',null).in('workshop_id',(list.data??[]).map(w=>w.id).concat(['00000000-0000-4000-8000-000000000000']));
 const taken=new Map<string,number>();for(const r of counts.data??[])taken.set(r.workshop_id,(taken.get(r.workshop_id)??0)+1);
 const current=(list.data??[]).find(w=>w.id===selected)??null;
 const people=current?await s.admin.from('workshop_participants').select('user_id,registered_at,exercise_response,exercise_submitted_at,attendance').eq('workshop_id',current.id).is('cancelled_at',null).order('registered_at'):null;
 const names=people?.data?.length?new Map(((await s.admin.from('profiles').select('id,full_name').in('id',people.data.map(p=>p.user_id))).data??[]).map(p=>[p.id,p.full_name||'Persona inscrita'])):new Map<string,string>();
 const canConfirm=Boolean(current&&(current.facilitator_id===s.user.id||s.access.owner)&&Date.now()>=Date.parse(current.starts_at));
 return <LocalizedContent><main className="wrap academic-editor-page"><header className="gx-heading"><p className="gx-eyebrow">Administración de Garciloga · Calidad académica</p><h1>Talleres guiados</h1></header>
  <p>Crea talleres, publícalos y confirma la asistencia al terminar. Quien crea un taller queda como persona facilitadora.</p>
  {q.error&&<p role="alert">{ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">Cambio guardado.</p>}
  {current&&<section className="card"><h2>{current.title}</h2><p>{STATE_LABELS[current.state as WorkshopState]} · {current.starts_at.slice(0,16).replace('T',' ')} UTC · {taken.get(current.id)??0}/{current.capacity} inscritos</p>
   {canEdit&&<div className="ds-state-actions">{(Object.keys(ACTIONS) as (keyof typeof ACTIONS)[]).filter(a=>workshopTransition(current.state,a)).map(a=><form key={a} method="post" action="/api/internal/academic/workshops"><input type="hidden" name="action" value={a}/><input type="hidden" name="workshop_id" value={current.id}/><input type="hidden" name="expected" value={current.state}/><button className={a==='publish'?'btn':'btn secondary'}>{ACTIONS[a]}</button></form>)}</div>}
   <h3>Participantes</h3>{people?.data?.length?<div style={{overflowX:'auto'}}><table><thead><tr><th scope="col">Persona</th><th scope="col">Ejercicio</th><th scope="col">Asistencia</th><th scope="col">Evidencia</th></tr></thead><tbody>
    {people.data.map(p=><tr key={p.user_id}><td>{names.get(p.user_id)??'Persona inscrita'}</td>
     <td>{p.exercise_submitted_at?<details><summary>Entregado</summary><p style={{whiteSpace:'pre-wrap'}}>{p.exercise_response}</p></details>:'Pendiente'}</td>
     <td>{canConfirm&&p.user_id!==s.user.id?<form method="post" action="/api/internal/academic/workshops"><input type="hidden" name="action" value="attendance"/><input type="hidden" name="workshop_id" value={current.id}/><input type="hidden" name="user_id" value={p.user_id}/>
      <button className={p.attendance==='attended'?'btn':'btn secondary'} name="attendance" value="attended">Asistió</button> <button className={p.attendance==='absent'?'btn':'btn secondary'} name="attendance" value="absent">No asistió</button></form>:p.attendance==='attended'?'Asistió':p.attendance==='absent'?'No asistió':'Pendiente'}</td>
     <td>{EVIDENCE[participationEvidence({registered:true,attendance:p.attendance as 'pending'|'attended'|'absent',submitted:Boolean(p.exercise_submitted_at)})]}</td></tr>)}
   </tbody></table></div>:<p>Nadie se ha inscrito todavía.</p>}</section>}
  {canEdit&&<form className="card" method="post" action="/api/internal/academic/workshops"><h2>Nuevo taller</h2><input type="hidden" name="action" value="create"/>
   <label>Identificador<input name="slug" required minLength={3} maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*"/></label>
   <label>Título<input name="title" required minLength={3} maxLength={120}/></label>
   <label>Descripción<textarea name="description" rows={3} required minLength={20} maxLength={2000}/></label>
   <label>Ejercicio práctico<textarea name="exercise" rows={3} required minLength={20} maxLength={2000}/></label>
   <label>Recursos (una línea por recurso: «Etiqueta | https://…»)<textarea name="resources" rows={3} maxLength={4000}/></label>
   <label>Inicio (fecha y hora con zona, por ejemplo 2026-11-05T17:00-06:00)<input name="starts_at" required/></label>
   <label>Duración en minutos<input name="duration_minutes" type="number" min={15} max={480} defaultValue={60} required/></label>
   <label>Cupo<input name="capacity" type="number" min={1} max={500} defaultValue={25} required/></label>
   <label>Enlace de la sesión (https, solo lo ven personas inscritas)<input name="meeting_url" type="url" maxLength={500}/></label>
   <button className="btn">Crear borrador</button></form>}
  <section className="card"><h2>Talleres · {(list.data??[]).length}</h2>{(list.data??[]).length?<ul>{(list.data??[]).map(w=><li key={w.id}><Link prefetch={false} href={'/internal/academic/workshops?w='+w.id}>{w.title}</Link> · {STATE_LABELS[w.state as WorkshopState]} · {w.starts_at.slice(0,10)} · {taken.get(w.id)??0}/{w.capacity}</li>)}</ul>:<p className="gds-empty-inline">Aún no hay talleres.</p>}</section>
  <p><Link className="btn secondary" href="/internal/academic/courses">Editor de cursos</Link> <Link className="btn secondary" href="/internal">Centro interno</Link></p>
 </main></LocalizedContent>;
}

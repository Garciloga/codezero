import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../components/localization/server';
import {translatedMetadata} from '../../lib/localization/metadata';
import {createAdminSupabase} from '../../lib/admin';
import {workspaceUser} from '../../lib/workspace-server';
import {exerciseOpen,participationEvidence,workshopsEnabled,type WorkshopResource} from '../../lib/workshops';
import { Button, TextArea } from "../ui";
import styles from './workshops.module.css';
export const dynamic='force-dynamic';
export async function generateMetadata(){return translatedMetadata({title:'Talleres guiados',robots:{index:false,follow:false}});}
const ERRORS:Record<string,string>={NOT_OPEN:'Este taller no admite inscripciones.',ALREADY_STARTED:'El taller ya empezó.',FULL:'El taller no tiene lugares disponibles.',NOT_REGISTERED:'Primero inscríbete en el taller.',OUTSIDE_WINDOW:'El ejercicio se entrega desde el inicio del taller hasta 7 días después.',INVALID_RESPONSE:'Escribe una respuesta de 20 a 6000 caracteres.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};
const DONE:Record<string,string>={register:'Inscripción confirmada.',cancel:'Inscripción cancelada.',submit:'Ejercicio entregado.'};
const EVIDENCE={none:'',registered:'Inscrito',partial:'Participación parcial',complete:'Participación completa: asistencia confirmada y ejercicio entregado'} as const;
const fmt=(iso:string)=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(iso));

/** AC-08 · Talleres guiados: inscripción, recursos, ejercicio y evidencia de participación. */
export default async function Workshops({searchParams}:{searchParams:Promise<{error?:string;done?:string}>}){
 if(!workshopsEnabled())notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams;
 const [list,mine]=await Promise.all([
  session.supabase.from('workshops').select('id,title,description,exercise,resources,starts_at,duration_minutes,capacity,state').in('state',['published','closed']).gte('starts_at',new Date(Date.now()-30*86400000).toISOString()).order('starts_at',{ascending:true}).limit(50),
  session.supabase.from('workshop_participants').select('workshop_id,cancelled_at,exercise_response,exercise_submitted_at,attendance').eq('user_id',session.user.id),
 ]);
 if(list.error||mine.error)return <LocalizedContent><main className={`wrap ${styles.page}`}><header className="gx-heading"><h1>Talleres guiados</h1></header><p role="alert">No pudimos cargar los talleres. Inténtalo de nuevo.</p></main></LocalizedContent>;
 const own=new Map((mine.data??[]).map(p=>[p.workshop_id,p]));
 const now=Date.now();
 // Session link only for active registrations, from 15 minutes before until the end; read server-side.
 const live=(list.data??[]).filter(w=>{const p=own.get(w.id),s=Date.parse(w.starts_at);return p&&!p.cancelled_at&&now>=s-15*60000&&now<=s+w.duration_minutes*60000;}).map(w=>w.id);
 const links=live.length?new Map(((await createAdminSupabase().from('workshops').select('id,meeting_url').in('id',live)).data??[]).map(r=>[r.id,r.meeting_url])):new Map<string,string|null>();
 return <LocalizedContent><main className={`wrap ${styles.page}`}><header className="gx-heading"><p className="gx-eyebrow">ACADEMIA</p><h1>Talleres guiados</h1></header>
  <p>Sesiones en vivo con una persona facilitadora, recursos y un ejercicio práctico. La participación completa requiere asistencia confirmada por quien facilita y el ejercicio entregado. No acredita competencias ni emite certificados.</p>
  {q.error&&<p role="alert">{ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">{DONE[q.done]??'Listo.'}</p>}
  {!(list.data??[]).length&&<p className="gds-empty-inline">No hay talleres programados por ahora.</p>}
  {(list.data??[]).map(w=>{const p=own.get(w.id),active=Boolean(p&&!p.cancelled_at),started=now>=Date.parse(w.starts_at);
   const evidence=participationEvidence(p?{registered:active,attendance:p.attendance as 'pending'|'attended'|'absent',submitted:Boolean(p.exercise_submitted_at)}:null);
   return <section className={`card ${styles.workshop}`} key={w.id} id={'w-'+w.id}>
    <div className={styles.badges}><span className="pill">{w.state==='closed'?'Cerrado':started?'En curso o terminado':'Próximo'}</span>{evidence!=='none'&&<span className="pill">{EVIDENCE[evidence]}</span>}</div>
    <h2>{w.title}</h2><p className={styles.schedule}>{fmt(w.starts_at)} · {w.duration_minutes} min · cupo {w.capacity}</p><p>{w.description}</p>
    {(w.resources as WorkshopResource[]).length>0&&<div className={styles.resources}><h3>Recursos</h3><ul>{(w.resources as WorkshopResource[]).map(r=><li key={r.url}><a href={r.url} target="_blank" rel="noopener noreferrer">{r.label}</a></li>)}</ul></div>}
    {links.get(w.id)&&<p><a className="btn" href={links.get(w.id)!} target="_blank" rel="noopener noreferrer">Entrar a la sesión</a></p>}
    {w.state==='published'&&!started&&<form method="post" action="/api/workshops"><input type="hidden" name="workshop_id" value={w.id}/>
     <button className={active?'btn secondary':'btn'} name="action" value={active?'cancel':'register'}>{active?'Cancelar inscripción':'Inscribirme'}</button></form>}
    {active&&<div className={styles.exercise}><h3>Ejercicio</h3><p>{w.exercise}</p>
     {exerciseOpen(w.starts_at,now)?<form method="post" action="/api/workshops"><input type="hidden" name="workshop_id" value={w.id}/><input type="hidden" name="action" value="submit"/>
      <TextArea label="Tu respuesta" name="response" maxLength={6000} minLength={20} defaultValue={p?.exercise_response??''} isRequired rows={6} />
      <Button type="submit">{p?.exercise_submitted_at?'Actualizar entrega':'Entregar ejercicio'}</Button></form>
      :<p className="muted">{started?'El plazo de entrega terminó.':'Podrás entregarlo cuando empiece el taller y hasta 7 días después.'}</p>}</div>}
   </section>;})}
  <p><Link className="btn secondary" href="/inicio">Volver a Mi Garciloga</Link></p>
 </main></LocalizedContent>;
}

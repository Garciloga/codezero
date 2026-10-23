import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import TzField from '../../../components/enterprise/tz-field';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {organizationView} from '../../../../lib/organization-server';
import {validToken} from '../../../../lib/passport-connect';
import {integrationsEnabled} from '../../../../lib/integrations-core';
import {MANAGER_ROLES,TALENT_ERRORS,conflicts,talentCoreEnabled} from '../../../../lib/talent-core';
export const dynamic='force-dynamic';
const DONE:Record<string,string>={'schedule.create':'Sesión programada.','schedule.move':'Sesión reprogramada; avisamos a las personas inscritas.','schedule.cancel':'Sesión cancelada; avisamos a las personas inscritas.',
 'schedule.enroll':'Persona inscrita y avisada.','schedule.status':'Estado actualizado.','schedule.unavailable':'Disponibilidad actualizada.','calendar.rotate':'Nuevo enlace de calendario creado; el anterior dejó de funcionar.','calendar.revoke':'Enlace de calendario desactivado.','calendar.import':'Calendario conectado; importamos tus horas ocupadas.','calendar.import_remove':'Importación de calendario desactivada y horas importadas borradas.'};
const ENROLL:Record<string,string>={enrolled:'Inscrita',attended:'Asistió',absent:'No asistió',withdrawn:'Retirada'};
const fmt=(iso:string)=>new Date(iso).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'})+' UTC';
type Session={id:string;title:string;starts_at:string;ends_at:string;location:string|null;capacity:number;status:string;created_by:string;facilitator_id:string|null};

/** RV-3 · EXP-ENT-03 Training Scheduler: sesiones, cupo, conflictos de horario y disponibilidad declarada (sin leer calendarios). */
export default async function Schedule({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!workspaceEnabled()||!talentCoreEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams,uid=session.user.id;
 const me=await session.supabase.from('organization_memberships').select('role').eq('organization_id',org).eq('user_id',uid).eq('active',true).maybeSingle();
 if(me.error||!me.data)notFound();
 const manager=MANAGER_ROLES.includes(me.data.role),owner=['owner','admin'].includes(me.data.role);
 const view=manager?await organizationView(org,MANAGER_ROLES):null;
 const since=new Date(Date.now()-14*86400000).toISOString();
 const [sessions,enrolls,unavail,catalog]=await Promise.all([
  session.supabase.from('training_sessions').select('id,title,starts_at,ends_at,location,capacity,status,created_by,facilitator_id').eq('organization_id',org).gte('ends_at',since).order('starts_at').limit(300),
  session.supabase.from('training_session_enrollments').select('session_id,user_id,status').eq('organization_id',org).limit(5000),
  session.supabase.from('training_unavailability').select('id,user_id,starts_at,ends_at,note').eq('organization_id',org).gte('ends_at',new Date().toISOString()).order('starts_at').limit(2000),
  manager?session.supabase.from('learning_activity_catalog').select('id,title').eq('active',true).order('id').limit(500):Promise.resolve({data:[],error:null}),
 ]);
 if(sessions.error||enrolls.error||unavail.error||catalog.error)throw Error('SCHEDULE_UNAVAILABLE');
 const list=(sessions.data??[]) as Session[],byId=new Map(list.map(s=>[s.id,s]));
 const names=new Map((view?.people??[]).map(p=>[p.user_id,p.display_name]));const name=(id:string)=>id===uid?'Tú':names.get(id)??'Persona';
 const manageable=(view?.people??[]).filter(p=>p.user_id!==uid).sort((a,b)=>a.display_name.localeCompare(b.display_name));
 const active=(enrolls.data??[]).filter(e=>e.status==='enrolled');
 const busy=[...active.flatMap(e=>{const s=byId.get(e.session_id);return s&&s.status==='scheduled'?[{user_id:e.user_id,session_id:s.id,starts_at:s.starts_at,ends_at:s.ends_at}]:[];}),
  ...(unavail.data??[]).map(u=>({user_id:u.user_id,starts_at:u.starts_at,ends_at:u.ends_at}))];
 const now=Date.now(),upcoming=list.filter(s=>s.status==='scheduled'&&Date.parse(s.ends_at)>now),past=list.filter(s=>s.status==='scheduled'&&Date.parse(s.starts_at)<=now);
 const mine=(enrolls.data??[]).filter(e=>e.user_id===uid).map(e=>({e,s:byId.get(e.session_id)})).filter(x=>x.s);
 const hidden=(extra:Record<string,string>)=><><input type="hidden" name="organization_id" value={org}/>{Object.entries(extra).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}</>;
 return <LocalizedContent><main className="wrap"><span className="pill">Training Scheduler</span><h1>Agenda de formación</h1>
  <p>Sesiones de formación por equipo y puesto con cupo, responsables y detección de choques de horario. La disponibilidad la declara cada persona; Garciloga no lee calendarios externos.</p>
  {q.error&&<p role="alert">{TALENT_ERRORS[q.error]??TALENT_ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">{DONE[q.done]??'Listo.'}</p>}
  <section className="card"><h2>Mis sesiones</h2>{mine.length?<ul>{mine.map(({e,s})=><li key={e.session_id}><strong>{s!.title}</strong> · {fmt(s!.starts_at)}{s!.location?` · ${s!.location}`:''} · {s!.status==='cancelled'?'Cancelada':ENROLL[e.status]}
   {e.status==='enrolled'&&s!.status==='scheduled'&&Date.parse(s!.starts_at)>now&&<form method="post" action="/api/teams/talent" style={{display:'inline'}}>{hidden({action:'schedule.status',session_id:s!.id,user_id:uid,status:'withdrawn'})} <button className="btn secondary">Retirarme</button></form>}</li>)}</ul>:<p>No tienes sesiones programadas.</p>}</section>
  <section className="card"><h2>Mi calendario</h2><p className="muted">Suscribe tu calendario (Google, Outlook, Apple) a tus sesiones de formación con un enlace privado de solo lectura. Garciloga no accede a tu calendario.</p>
   {validToken(q.feed)&&<p role="status">Copia este enlace ahora; no se mostrará otra vez: <code style={{wordBreak:'break-all'}}>{new URL(`/api/calendar/${q.feed}.ics`,process.env.NEXT_PUBLIC_APP_URL??'https://codezero-nine.vercel.app').toString()}</code></p>}
   <form method="post" action="/api/teams/talent" style={{display:'inline'}}>{hidden({action:'calendar.rotate'})}<button className="btn secondary">Crear o renovar enlace</button></form> <form method="post" action="/api/teams/talent" style={{display:'inline'}}>{hidden({action:'calendar.revoke'})}<button className="btn secondary">Desactivar enlace</button></form></section>
  {integrationsEnabled()&&<section className="card"><h2>Importar mis horas ocupadas</h2><p className="muted">Opcional. Pega la dirección privada ICS de tu calendario (Google: «Dirección secreta en formato iCal»; Outlook: «Publicar calendario»). Solo guardamos bloques ocupado/libre, sin títulos ni asistentes, y se actualiza cada hora. Puedes desconectarlo y borrar lo importado cuando quieras.</p>
   <form method="post" action="/api/teams/integrations"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="calendar.import"/><label>Dirección ICS privada<input type="url" name="ics_url" required maxLength={1500} autoComplete="off"/></label><button className="btn secondary">Conectar calendario</button></form>
   <form method="post" action="/api/teams/integrations"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="calendar.import_remove"/><button className="btn secondary">Desconectar y borrar</button></form></section>}
  <section className="card"><h2>Mi disponibilidad</h2><p className="muted">Declara vacaciones, guardias o periodos en los que no puedes asistir. Tu gestor solo ve el periodo y la nota.</p>
   {(unavail.data??[]).filter(u=>u.user_id===uid).map(u=><p key={u.id}>{fmt(u.starts_at)} → {fmt(u.ends_at)}{u.note?` · ${u.note}`:''} <form method="post" action="/api/teams/talent" style={{display:'inline'}}>{hidden({action:'schedule.unavailable',remove_id:u.id})}<button className="btn secondary">Quitar</button></form></p>)}
   <form method="post" action="/api/teams/talent">{hidden({action:'schedule.unavailable'})}<TzField/>
    <label>Desde<input type="datetime-local" name="starts_at" required/></label><label>Hasta<input type="datetime-local" name="ends_at" required/></label><label>Nota (opcional)<input name="note" maxLength={200}/></label><button className="btn secondary">Declarar no disponible</button></form></section>
  {manager&&<><section className="card"><h2>Próximas sesiones</h2>{upcoming.length?upcoming.map(s=>{const people=(enrolls.data??[]).filter(e=>e.session_id===s.id&&e.status==='enrolled');const clash=conflicts(s,busy);
   const canEdit=s.created_by===uid||owner;
   return <article key={s.id} style={{borderTop:'1px solid var(--line, #ddd)',paddingTop:12,marginTop:12}}><h3>{s.title}</h3><p>{fmt(s.starts_at)} – {fmt(s.ends_at)}{s.location?` · ${s.location}`:''} · {people.length}/{s.capacity} lugares{s.facilitator_id?` · facilita ${name(s.facilitator_id)}`:''}</p>
    {people.length>0&&<p>Inscritas: {people.map(e=>name(e.user_id)).join(', ')}</p>}
    {people.length<s.capacity&&Date.parse(s.starts_at)>now&&<form method="post" action="/api/teams/talent">{hidden({action:'schedule.enroll',session_id:s.id})}
     <label>Inscribir<select name="user_id" required>{manageable.filter(p=>!people.some(e=>e.user_id===p.user_id)).map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}{clash.has(p.user_id)?' · choque de horario':''}</option>)}</select></label><button className="btn secondary">Inscribir</button></form>}
    {canEdit&&<details><summary>Reprogramar o cancelar</summary><form method="post" action="/api/teams/talent">{hidden({action:'schedule.move',session_id:s.id})}<TzField/>
     <label>Nuevo inicio<input type="datetime-local" name="starts_at" required/></label><label>Nuevo fin<input type="datetime-local" name="ends_at" required/></label><button className="btn secondary">Reprogramar</button></form>
     <form method="post" action="/api/teams/talent">{hidden({action:'schedule.cancel',session_id:s.id})}<button className="btn secondary">Cancelar sesión</button></form></details>}
   </article>;}):<p>No hay sesiones próximas.</p>}</section>
  {past.length>0&&<section className="card"><h2>Registrar asistencia</h2>{past.slice(-30).map(s=>{const people=(enrolls.data??[]).filter(e=>e.session_id===s.id&&e.status!=='withdrawn'&&e.user_id!==uid);if(!people.length)return null;
   return <div key={s.id}><h3>{s.title} · {fmt(s.starts_at)}</h3><ul>{people.map(e=><li key={e.user_id}>{name(e.user_id)} · {ENROLL[e.status]} {['attended','absent'].map(st=><form key={st} method="post" action="/api/teams/talent" style={{display:'inline'}}>{hidden({action:'schedule.status',session_id:s.id,user_id:e.user_id,status:st})} <button className="btn secondary">{ENROLL[st]}</button></form>)}</li>)}</ul></div>;})}</section>}
  <form className="card" method="post" action="/api/teams/talent"><h2>Programar sesión</h2>{hidden({action:'schedule.create'})}<TzField/>
   <label>Título<input name="title" required minLength={3} maxLength={160}/></label>
   <label>Actividad relacionada (opcional)<select name="activity_id" defaultValue=""><option value="">Ninguna</option>{(catalog.data??[]).map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label>
   <label>Facilitador (opcional)<select name="facilitator_id" defaultValue=""><option value="">Sin asignar</option>{(view?.people??[]).map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}</select></label>
   <label>Inicio<input type="datetime-local" name="starts_at" required/></label><label>Fin (máximo 12 horas)<input type="datetime-local" name="ends_at" required/></label>
   <label>Lugar o enlace (opcional)<input name="location" maxLength={200}/></label><label>Cupo<input type="number" name="capacity" min={1} max={500} defaultValue={20} required/></label>
   <button className="btn">Programar</button></form></>}
  <p><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></p>
 </main></LocalizedContent>;
}

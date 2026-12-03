import {buttonClass} from '../../../../ui';
import styles from '../operations.module.css';
import 'server-only';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {agendaConflicts,ownerSla} from '../../../../../lib/harkat/headhunting-15';
import '../../crm-premium.css';
import '../../crm-owner-premium.css';
import '../headhunting.css';
import '../operador/operador.css';
import '../head-hub.css';
import { Button } from "../../../../ui";
export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Agenda y SLA de headhunting',robots:{index:false,follow:false},referrer:'no-referrer'};
const format=(value:string)=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(value))+' CDMX';
export default async function HarkatAgenda(){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const db=createAdminSupabase(),now=new Date();
 const [requests,sessions,activities,organizations,briefs]=await Promise.all([
  db.from('talent_employer_requests').select('id,organization_id,position_title,status,created_at,position_key').order('created_at',{ascending:false}).limit(500),
  db.from('talent_employer_case_sessions').select('id,request_id,link_id,title,kind,status,scheduled_at,duration_minutes')
    .in('status',['planned','in_progress']).not('scheduled_at','is',null).order('scheduled_at',{ascending:true}).limit(500),
  db.from('talent_employer_case_activities').select('id,request_id,status,due_at,next_step,summary,created_at')
   .in('status',['planned','in_progress']).not('due_at','is',null).order('due_at',{ascending:true}).limit(800),
  db.from('organizations').select('id,name').limit(800),
  db.from('talent_employer_case_brief_revisions').select('request_id,revision,interview_windows')
   .order('created_at',{ascending:false}).limit(800)
 ]);
 if([requests,sessions,activities,organizations,briefs].some(x=>x.error))
  return <main className="wrap harkat-headhunter"><header className="gx-heading"><h1>Agenda de selección</h1></header><p role="alert">No se pueden cargar todas las fuentes de la agenda. No mostramos cifras incompletas.</p></main>;
 const list=requests.data??[],dates=sessions.data??[],pending=activities.data??[];
 const names=new Map((organizations.data??[]).map(x=>[x.id,x.name]));
 const byCase=new Map(list.map(x=>[x.id,x]));
 const windows=new Map<string,string>();
 for(const item of briefs.data??[])if(!windows.has(item.request_id))windows.set(item.request_id,item.interview_windows);
 const schedule=agendaConflicts(dates).filter(x=>Date.parse(x.scheduled_at??'')>=now.getTime()-86400000);
 const urgent=list.map(x=>({...x,sla:ownerSla(x,pending,now)})).filter(x=>['red','amber'].includes(x.sla.level))
  .sort((a,b)=>({red:0,amber:1,green:2,closed:3}[a.sla.level]-{red:0,amber:1,green:2,closed:3}[b.sla.level]));
 const due=pending.filter(x=>!['completed','canceled','rejected'].includes(byCase.get(x.request_id)?.status??'canceled'));
 const overdue=due.filter(x=>Date.parse(x.due_at??'')<now.getTime());
 const upcoming=due.filter(x=>Date.parse(x.due_at??'')>=now.getTime()).slice(0,50);
 const truncated=list.length===500||dates.length===500||pending.length===800||briefs.data?.length===800;
 return <main className={`wrap crm-x crm-owner-ui harkat-headhunter hh15 ${styles.page}`}>
  <header className={`hh-hero ${styles.hero}`}><div className="gx-heading"><p className="gx-eyebrow">HARKAT · OPERACIÓN PRIVADA</p><h1>Agenda y alertas de búsqueda</h1>
   <p>Entrevistas, disponibilidad levantada, compromisos y semáforos SLA calculados desde expedientes reales. No se envían correos automáticos ni se confirma disponibilidad por una fuente externa.</p></div>
   <nav className={styles.nav} aria-label="Secciones relacionadas"><Link className={buttonClass({variant:'secondary'})} href="/admin/crm/headhunting">Cartera Harkat</Link><Link className={buttonClass({variant:'secondary'})} href="/admin/crm/headhunting/radar">Radar de posiciones</Link></nav>
  </header>
  <div className={`hh15-stats ${styles.metrics}`}>
   <article><strong>{schedule.length}</strong><span>Sesiones en la agenda</span></article>
   <article><strong>{schedule.filter(x=>x.conflict).length}</strong><span>Posibles cruces de horarios</span></article>
   <article><strong>{overdue.length}</strong><span>Recordatorios vencidos</span></article>
   <article><strong>{urgent.length}</strong><span>Encargos con seguimiento SLA</span></article>
  </div>
  <nav className="head-jumps" aria-label="Secciones de la agenda"><a href="#entrevistas">Entrevistas</a><a href="#alertas">Alertas SLA</a><a href="#recordatorios">Recordatorios</a></nav>
  {truncated&&<p role="alert" className="hh15-note">Algunos orígenes superaron el límite de lectura: el tablero es parcial, abre cada expediente para confirmar compromisos.</p>}
  <section className={`crm-card hh15-panel ${styles.panel}`}><h2>Calendario de entrevistas y ejercicios</h2>
   <p>Horario mostrado en Ciudad de México. La disponibilidad levantada en el briefing es orientativa: confírmala con cliente y candidato antes de enviar la convocatoria.</p>
   {!schedule.length?<p>Sin sesiones pendientes programadas.</p>:
    <div className="hh15-cards">{schedule.slice(0,80).map(s=>{
     const c=byCase.get(s.request_id);
     return <article className="hh15-subcard" key={s.id}>
      <h3>{s.title}</h3>
      <p><strong>{s.scheduled_at?format(s.scheduled_at):'Sin horario'}</strong> · {s.duration_minutes} min · {s.kind}</p>
      <p>{c?.position_title??'Encargo'} · {c?names.get(c.organization_id)??'Empresa':'Expediente'}</p>
      {s.conflict&&<p role="alert"><strong>Posible conflicto:</strong> existe otra entrevista que se superpone.</p>}
      {windows.has(s.request_id)&&<p><strong>Ventanas registradas:</strong> {windows.get(s.request_id)}</p>}
      <Link href={'/admin/crm/talent/operaciones?case='+encodeURIComponent(s.request_id)}>Abrir sesión y comentarios</Link>
     </article>;
    })}</div>}
  </section>
  <section className={`crm-card hh15-panel ${styles.panel}`}><h2>SLA · Expedientes que requieren intervención</h2>
   {!urgent.length?<p>Sin alertas SLA en los casos consultados.</p>:<div className="hh15-cards">
    {urgent.slice(0,60).map(x=><article className="hh15-subcard" key={x.id}>
     <h3>{x.position_title}</h3><p><strong>{x.sla.level==='red'?'Prioridad alta':'Seguimiento'}</strong> · {x.sla.reason}</p>
     <p>{names.get(x.organization_id)??'Empresa'} · {x.status}</p>
     <Link href={'/admin/crm/headhunting/operador?case='+encodeURIComponent(x.id)}>Abrir expediente y briefing</Link>
    </article>)}</div>}
  </section>
  <section className={`crm-card hh15-panel ${styles.panel}`}><h2>Recordatorios y acciones</h2>
   <p>Las fechas registradas funcionan como alertas dentro de Harkat cuando abres este tablero. No hay notificaciones programadas por correo, WhatsApp ni calendario externo.</p>
   <h3>Vencidos ({overdue.length})</h3>
   {!overdue.length?<p>No hay acciones vencidas.</p>:
    <ul>{overdue.slice(0,60).map(x=><li key={x.id}>
     <strong>{x.next_step||x.summary||'Compromiso de seguimiento'}</strong> · {x.due_at?format(x.due_at):''}
     {' · '}<Link href={'/admin/crm/talent/operaciones?case='+encodeURIComponent(x.request_id)}>Gestionar</Link>
     <form className={styles.inlineForm} action="/api/admin/crm/talent/operations" method="post">
      <input type="hidden" name="action" value="activity_complete"/>
      <input type="hidden" name="requestId" value={x.request_id}/>
      <input type="hidden" name="activityId" value={x.id}/>
      <Button variant="secondary" type="submit">Marcar atendido</Button>
     </form>
    </li>)}</ul>}
   <h3>Próximos ({upcoming.length} visibles)</h3>
   {!upcoming.length?<p>No hay próximos recordatorios registrados.</p>:
    <ul>{upcoming.map(x=><li key={x.id}>
     <strong>{x.next_step||x.summary||'Próxima acción'}</strong> · {x.due_at?format(x.due_at):''}
     {' · '}<Link href={'/admin/crm/talent/operaciones?case='+encodeURIComponent(x.request_id)}>Gestionar</Link>
     <form className={styles.inlineForm} action="/api/admin/crm/talent/operations" method="post">
      <input type="hidden" name="action" value="activity_complete"/>
      <input type="hidden" name="requestId" value={x.request_id}/>
      <input type="hidden" name="activityId" value={x.id}/>
      <Button variant="secondary" type="submit">Marcar atendido</Button>
     </form>
    </li>)}</ul>}
  </section>
 </main>;
}

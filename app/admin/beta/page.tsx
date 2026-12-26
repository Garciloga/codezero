import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../lib/admin';
import {operationsStaff} from '../../../lib/operations-server';
import {CLOSED_BETA,BETA_STATUS_LABELS,BETA_READINESS_LABELS,BETA_AREA_LABELS,betaReadiness,type BetaStatus} from '../../../lib/closed-beta';
import LocalizedContent from '../../components/localization/server';
import styles from './admin-growth.module.css';
import { Button, TextField } from "../../ui";
const RESULTS:Record<string,string>={saved:'Cambios guardados.',BETA_FULL:'La beta ya tiene 20 lugares reservados.',UNKNOWN_LEARNER:'No hay un alumno activo con ese correo.',failed:'No se pudo guardar.'};
/** Closed beta with 10–20 learners (target 2 Nov 2026). */
export default async function BetaAdmin({searchParams}:{searchParams:Promise<{result?:string}>}){
 const staff=await operationsStaff();if(!staff)notFound();
 const {result}=await searchParams,admin=createAdminSupabase();
 const [participants,feedback]=await Promise.all([
  admin.from('beta_participants').select('user_id,status,invited_at,consent_at').order('invited_at'),
  admin.from('beta_feedback').select('id,user_id,area,rating,message,created_at').order('created_at',{ascending:false}).limit(200)]);
 if(participants.error||feedback.error)throw Error('BETA_DATA_UNAVAILABLE');
 const ids=(participants.data??[]).map(p=>p.user_id);
 const profiles=ids.length?(await admin.from('profiles').select('id,full_name,email').in('id',ids)).data??[]:[];
 const who=(id:string)=>{const p=profiles.find(x=>x.id===id);return p?.full_name||p?.email||id.slice(0,8);};
 const readiness=betaReadiness((participants.data??[]) as {status:BetaStatus;consent_at:string|null}[]);
 const ratings=(feedback.data??[]).map(f=>f.rating),avg=ratings.length?(ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(1):'—';
 return <LocalizedContent><main className={`wrap ${styles.page}`}>
  <header className="gx-heading"><h1>Beta cerrada</h1></header><p><Link prefetch={false} href="/admin/crm">CRM</Link> · <Link prefetch={false} href="/admin/operations">Operación</Link></p>
  {result&&<p role="status">{RESULTS[result]??RESULTS.failed}</p>}
  <section className={styles.stats}>
   <div className="card"><span className="muted">Activos con consentimiento</span><div className="stat">{readiness.active} / {CLOSED_BETA.min}</div></div>
   <div className="card"><span className="muted">Lugares reservados</span><div className="stat">{readiness.reserved} / {CLOSED_BETA.max}</div></div>
   <div className="card"><span className="muted">Días para la meta (2 nov)</span><div className="stat">{Math.max(0,readiness.daysLeft)}</div></div>
   <div className="card"><span className="muted">Calificación promedio</span><div className="stat">{avg}</div></div>
  </section>
  <p role="status">{BETA_READINESS_LABELS[readiness.status]}</p>
  <section className="card"><h2>Invitar alumno</h2><p className="muted">La persona necesita una cuenta activa de alumno. Después entra a /beta para aceptar el consentimiento; sin consentimiento no cuenta como activa.</p>
   <form action="/api/admin/beta" method="post"><input type="hidden" name="action" value="invite"/><TextField label="Correo de la cuenta" name="email" maxLength={200} isRequired type="email" /><Button type="submit" disabled={readiness.free===0}>Invitar</Button></form></section>
  <section className="card"><h2>Participantes</h2><ul>{participants.data?.map(p=><li key={p.user_id}><span translate="no">{who(p.user_id)}</span> · {BETA_STATUS_LABELS[p.status as BetaStatus]}{p.consent_at&&<> · consentimiento {p.consent_at.slice(0,10)}</>}
   {(p.status==='invited'||p.status==='active')&&<>{' '}<form className={styles.inlineActions} action="/api/admin/beta" method="post"><input type="hidden" name="user_id" value={p.user_id}/><Button variant="secondary" type="submit" name="action" value="completed">Completó</Button> <Button variant="secondary" type="submit" name="action" value="withdrawn">Retirar</Button></form></>}</li>)}</ul></section>
  <section className="card"><h2>Comentarios</h2>{feedback.data?.length?<ul>{feedback.data.map(f=><li key={f.id}><strong>{BETA_AREA_LABELS[f.area as keyof typeof BETA_AREA_LABELS]}</strong> · {f.rating}/5 · <span translate="no">{who(f.user_id)}</span> · {f.created_at.slice(0,10)}<p translate="no">{f.message}</p></li>)}</ul>:<p className="gds-empty-inline">Todavía no hay comentarios.</p>}</section>
 </main></LocalizedContent>;
}

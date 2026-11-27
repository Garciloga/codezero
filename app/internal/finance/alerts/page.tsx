import LocalizedContent from '../../../components/localization/server';
import '../finops/finops.css';
import {redirect,notFound} from 'next/navigation';
import {financeEnabled,financeSession} from '../../../../lib/finance-access';
import {FinanceNav,Notice} from '../finance-nav';
import styles from '../finance-panels.module.css';
import { Button } from "../../../ui";
export const dynamic='force-dynamic';
const kinds={finops_renewal:'Renovación',obligation_due:'Vencimiento',cfdi_missing:'CFDI faltante',cfdi_review:'Revisión CFDI',stripe_unreconciled:'Stripe sin conciliar'} as Record<string,string>;
const states={pending:'Pendiente de envío',sending:'Enviando',sent:'Enviado',failed:'Reintento programado',acknowledged:'Atendida',suppressed:'Resuelta'} as Record<string,string>;
export default async function Alerts({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 if(!financeEnabled())notFound();const s=await financeSession();if(!s)redirect('/login');const params=await searchParams;
 const {data,error}=await s.admin.from('finance_alerts').select('*').in('state',['pending','sending','sent','failed']).order('due_date',{ascending:true,nullsFirst:false}).limit(300);
 const history=await s.admin.from('finance_alerts').select('key,title,state,acknowledged_at,sent_at,created_at').in('state',['acknowledged','suppressed']).order('created_at',{ascending:false}).limit(30);
 if(error||history.error)throw Error('ALERTS_UNAVAILABLE');
 const write=s.access.permissions.has('finance.write'),delivery=process.env.GARCILOGA_FINANCE_ALERT_EMAIL==='1'&&Boolean(process.env.GARCILOGA_FINANCE_ALERT_TO);
 return <LocalizedContent><main className={`wrap finops-page ${styles.page}`}><FinanceNav current="alerts"/>
  <div className={styles.heading}><header className="gx-heading"><p className="gx-eyebrow">Administración de Garciloga · Finanzas</p><h1>Alertas de vencimiento</h1></header><p>Renovaciones, cuentas por pagar o cobrar, CFDI faltantes o cancelados y payouts sin conciliar. Se calculan cada día y cada aviso se envía una sola vez por ventana (30, 14, 7, 1 día y vencido).</p></div>
  <Notice params={params}/>
  <p className="muted">Envío por correo: {delivery?'activo (resumen diario, hasta cinco intentos con espera creciente).':'apagado; los avisos se muestran aquí.'}</p>
  {write&&<form method="post" action="/api/internal/finance/alerts"><input type="hidden" name="action" value="refresh"/><Button variant="secondary" type="submit">Recalcular ahora</Button></form>}
  <section className={`card ${styles.section}`}><h2>Abiertas · {(data??[]).length}</h2>{!(data??[]).length?<p className={styles.empty}>No hay alertas abiertas.</p>:<div className={styles.tableScroll} role="region" aria-label="Alertas financieras abiertas" tabIndex={0}><table><thead><tr>{['Tipo','Aviso','Fecha','Entrega','Acción'].map(t=><th scope="col" key={t}>{t}</th>)}</tr></thead><tbody>{(data??[]).map(a=><tr key={a.key}><td>{kinds[a.kind]}</td><td><span translate="no">{a.title}</span></td><td>{a.due_date??'—'}</td><td>{states[a.state]}{a.attempts>0&&` · ${a.attempts} intento${a.attempts===1?'':'s'}`}{a.last_error&&<><br/><span className="muted"><span translate="no">{a.last_error}</span></span></>}</td><td>{write&&<form method="post" action="/api/internal/finance/alerts"><input type="hidden" name="action" value="acknowledge"/><input type="hidden" name="key" value={a.key}/><Button variant="secondary" type="submit">Marcar atendida</Button></form>}</td></tr>)}</tbody></table></div>}</section>
  <section className={`card ${styles.section}`}><h2>Historial reciente</h2><ul className={styles.history}>{(history.data??[]).map(a=><li key={a.key}><span translate="no">{a.title}</span> · {states[a.state]}</li>)}</ul>{!(history.data??[]).length&&<p className={styles.empty}>Sin historial.</p>}</section>
 </main></LocalizedContent>;
}

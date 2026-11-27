import LocalizedContent from '../../../components/localization/server';
import '../finops/finops.css';
import {redirect,notFound} from 'next/navigation';
import {financeEnabled,financeSession} from '../../../../lib/finance-access';
import {reconciliationSummary,groupOf,type BalanceRow,type PayoutRow} from '../../../../lib/stripe-reconciliation';
import {FinanceNav,Notice} from '../finance-nav';
import {Button} from '../../../ui';
import styles from '../finance-panels.module.css';
export const dynamic='force-dynamic';
const money=(c:number,currency:string)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:currency.toUpperCase()}).format(c/100);
const groups={charges:'Cobros',refunds:'Reembolsos',disputes:'Disputas',fees:'Comisiones/impuestos Stripe',payouts:'Payouts',other:'Otros'} as const;
export default async function StripeReconciliation({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 if(!financeEnabled())notFound();const s=await financeSession();if(!s)redirect('/login');const params=await searchParams;
 const month=params.month&&/^\d{4}-(0[1-9]|1[0-2])$/.test(params.month)?params.month:new Date().toISOString().slice(0,7);
 const [y,m]=month.split('-').map(Number),start=`${month}-01`,end=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
 const [txns,payouts,runs]=await Promise.all([
  s.admin.from('finance_stripe_balance_transactions').select('*').gte('created_at',start).lt('created_at',end).order('created_at',{ascending:false}).limit(5001),
  s.admin.from('finance_stripe_payouts').select('*').gte('arrival_date',start).lt('arrival_date',end).order('arrival_date',{ascending:false}).limit(500),
  s.admin.from('finance_stripe_sync_runs').select('state,range_start,range_end,transactions,payouts,started_at,finished_at').order('started_at',{ascending:false}).limit(5)]);
 if(txns.error||payouts.error||runs.error)throw Error('STRIPE_RECONCILIATION_UNAVAILABLE');
 const rows=(txns.data??[]).slice(0,5000) as BalanceRow[],partial=(txns.data??[]).length>5000;
 const summary=reconciliationSummary(rows,(payouts.data??[]) as (PayoutRow&{transactions_net:number|null})[]);
 const write=s.access.permissions.has('finance.write'),today=new Date().toISOString().slice(0,10);
 return <LocalizedContent><main className={`wrap finops-page ${styles.page}`}><FinanceNav current="stripe"/>
  <div className={styles.heading}><header className="gx-heading"><p className="gx-eyebrow">Administración de Garciloga · Finanzas</p><h1>Conciliación Stripe</h1></header><p>Cobros, comisiones, reembolsos, disputas y payouts importados de Stripe en solo lectura. Las comisiones se muestran aparte del ingreso.</p></div>
  <Notice params={params}/>{partial&&<p role="alert">Vista parcial: más de 5,000 movimientos en el mes.</p>}
  <form method="get" className={styles.filter}><label>Mes<input type="month" name="month" defaultValue={month}/></label><Button type="submit" variant="secondary">Ver período</Button></form>
  {!summary.currencies.length&&<p className={styles.empty}>No hay movimientos importados para {month}.</p>}
  {summary.currencies.map(c=><section className={`card ${styles.section}`} key={c.currency}><h2>{c.currency.toUpperCase()} · {c.count} movimientos</h2><div className={styles.metrics}>
   {(Object.keys(groups) as (keyof typeof groups)[]).filter(g=>c.gross[g]).map(g=><article className={styles.metric} key={g}><p className="muted">{groups[g]} (importe bruto)</p><strong className="stat">{money(c.gross[g],c.currency)}</strong></article>)}
   <article className={styles.metric}><p className="muted">Comisiones cobradas por Stripe</p><strong className="stat">{money(c.fees,c.currency)}</strong></article>
   <article className={styles.metric}><p className="muted">Neto antes de payouts</p><strong className="stat">{money(c.net,c.currency)}</strong></article></div></section>)}
  <section className={`card ${styles.section}`}><h2>Payouts</h2><p>Un payout está conciliado cuando la suma neta de sus movimientos es igual al depósito. Los payouts manuales no exponen sus movimientos en Stripe y requieren revisión.</p>
   <div className={styles.tableScroll} role="region" aria-label="Payouts de Stripe" tabIndex={0}><table><thead><tr>{['Payout','Llegada','Importe','Movimientos','Estado'].map(t=><th scope="col" key={t}>{t}</th>)}</tr></thead><tbody>{(payouts.data??[]).map(p=><tr key={p.id}><td><code>{p.id}</code>{!p.automatic&&<><br/>Manual</>}</td><td>{p.arrival_date}</td><td>{money(Number(p.amount),p.currency)}</td><td>{p.transactions_count??0}{p.transactions_net!==null&&<><br/>{money(Number(p.transactions_net),p.currency)}</>}</td><td>{p.status!=='paid'?p.status:p.reconciled?'Conciliado':<b>Sin conciliar{p.transactions_net!==null&&` · diferencia ${money(Number(p.amount)-Number(p.transactions_net),p.currency)}`}</b>}</td></tr>)}</tbody></table></div>
   {!(payouts.data??[]).length&&<p className="gds-empty-inline">Sin payouts en el mes.</p>}<p className="muted">{summary.paidPayouts} pagados · {summary.unreconciled.length} sin conciliar · {summary.manualPayouts} manuales.</p></section>
  <section className={`card ${styles.section}`}><h2>Movimientos</h2><div className={styles.tableScroll} role="region" aria-label="Movimientos de Stripe" tabIndex={0}><table><thead><tr>{['Fecha','Tipo','Bruto','Comisión','Neto','Payout'].map(t=><th scope="col" key={t}>{t}</th>)}</tr></thead><tbody>{rows.slice(0,200).map(r=><tr key={r.id}><td>{r.created_at.slice(0,10)}</td><td>{groups[groupOf(r)]}<br/><span className="muted"><span translate="no">{r.reporting_category}</span></span></td><td>{money(r.amount,r.currency)}</td><td>{money(r.fee,r.currency)}</td><td>{money(r.net,r.currency)}</td><td>{r.payout_id?<code>{r.payout_id}</code>:r.status==='pending'?'Pendiente':'Disponible'}</td></tr>)}</tbody></table></div>{rows.length>200&&<p className="muted">Se muestran 200 de {rows.length} movimientos.</p>}</section>
  {write&&<section className={`card ${styles.section}`}><h2>Importar desde Stripe</h2><p>Lee transacciones de saldo y payouts. No crea cobros, reembolsos ni transferencias. Se ejecuta también cada día para los últimos tres días.</p>
   <form className={styles.importForm} method="post" action="/api/internal/finance/stripe"><label>Desde<input type="date" name="from" required defaultValue={start} max={today}/></label><label>Hasta<input type="date" name="to" required defaultValue={end>today?today:end} max={today}/></label><Button type="submit">Importar y conciliar</Button></form>
   <h3>Últimas importaciones</h3><ul className={styles.history}>{(runs.data??[]).map(r=><li key={r.started_at}>{r.started_at.slice(0,16).replace('T',' ')} · {({running:'en curso',completed:'completa',partial:'parcial',failed:'fallida'} as Record<string,string>)[r.state]} · {r.transactions} movimientos · {r.payouts} payouts</li>)}</ul></section>}
 </main></LocalizedContent>;
}

import LocalizedContent from '../../../components/localization/server';
import {financeEnabled,financeSession} from '../../../../lib/finance-access';
import {notFound} from 'next/navigation';
import {randomUUID} from 'node:crypto';
import {redirect} from 'next/navigation';
import {createAdminSupabase} from '../../../../lib/admin';
import {cashPlanning,daysUntil,outstanding,type Obligation} from '../../../../lib/finance-planning';
import {localeContext} from '../../../../lib/localization/server';
import {forecastCopy} from '../../../../lib/localization/finance-planning';
import { Button } from "../../../ui";
export default async function FinancePlanning({searchParams}:{searchParams:Promise<{updated?:string}>}){
 if(!financeEnabled())notFound();
 const session=await financeSession();if(!session)redirect('/login');const {access}=session;
 if(!access.permissions.has('finance.view'))redirect('/internal');
 const t=forecastCopy((await localeContext()).locale);
 const {data,error}=await createAdminSupabase().from('finance_obligations')
 .select('id,direction,counterparty,description,amount_total,amount_paid,due_date,state')
 .order('due_date',{ascending:true}).limit(501);
 if(error)throw new Error('FINANCE_OBLIGATIONS_UNAVAILABLE');
 const limited=(data??[]).length>500,obligations=(data??[]).slice(0,500) as Obligation[];
 const today=new Date().toISOString().slice(0,10);
 const summary=cashPlanning(obligations,today);
 const metrics=[
 [t.receivable,summary.outstandingReceivable],[t.payable,summary.outstandingPayable],
 [t.collected,summary.paidReceivables],[t.paid,summary.paidPayables],
 [t.overdueIn,summary.overdueReceivable],[t.overdueOut,summary.overduePayable],
 [t.overdueCount,summary.overdueCount],[t.soon,summary.dueSoonCount]
 ] as const;
 const money=(x:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(x);
 const recommendation=summary.recommendation.type==='collection'?[t.collection,t.collectionWhy]
  :summary.recommendation.type==='liquidity'?[t.liquidity,t.liquidityWhy]:[t.monitor,t.monitorWhy];
 return <LocalizedContent><main className="wrap">
 <div className="nav"><div><header className="gx-heading"><p className="gx-eyebrow">{t.heading}</p><h1>{t.title}</h1></header><p className="muted">{t.subtitle}</p></div><a href="/internal/finance" className="btn secondary">{t.back}</a></div>
 {(await searchParams).updated&&<p role="status">{t.updated}</p>}
 {limited&&<p role="alert">{t.limit}</p>}
 <section className="grid grid4">{metrics.map(([label,value])=><div className="card" key={label}><p className="muted">{label}</p><strong className="stat">{typeof value==='number'&&(label===t.overdueCount||label===t.soon)?String(value):money(value)}</strong></div>)}</section>
 <section className="card"><p>Los pagos manuales de esta vista actualizan el saldo. Los pagos de proveedores registrados en Gastos y renovaciones generan además el egreso en el libro financiero.</p><h2>{t.forecast}</h2><div className="vivo-table-scroll"><table><thead><tr><th>{t.horizon}</th><th>{t.incoming}</th><th>{t.outgoing}</th><th>{t.optimistic}</th><th>{t.prudent}</th><th>{t.stress}</th></tr></thead>
 <tbody>{summary.projections.map(p=><tr key={p.days}><td>{p.days}</td><td>{money(p.predictedIn)}</td><td>{money(p.committedOut)}</td><td>{money(p.optimistic)}</td><td>{money(p.prudent)}</td><td>{money(p.stressed)}</td></tr>)}</tbody></table></div><p className="muted">{t.caution}</p></section>
 <section className="card"><h2>{t.recommend}</h2><h3>{recommendation[0]}</h3><p>{recommendation[1]}</p><p><b>{t.review}</b> <time dateTime={summary.nextReview}>{summary.nextReview}</time></p><p className="muted">{t.advice}</p></section>
 {access.permissions.has('finance.write')&&<section className="card"><h2>{t.newTitle}</h2><form action="/api/internal/finance/obligations" method="post" style={{display:'grid',gap:12,maxWidth:600}}>
 <input name="action" type="hidden" value="create"/><input type="hidden" name="request_key" value={randomUUID()}/>
 <label>{t.type}<select name="direction"><option value="receivable">{t.client}</option><option value="payable">{t.supplier}</option></select></label>
 <label>{t.counterparty}<input name="counterparty" required minLength={2} maxLength={140}/></label>
 <label>{t.description}<input name="description" required minLength={3} maxLength={240}/></label>
 <label>{t.amount}<input type="number" name="amount_total" required min="0.01" max="9999999999" step="0.01"/></label>
 <label>{t.dueDate}<input type="date" name="due_date" required/></label>
 <Button type="submit">{t.create}</Button></form></section>}
 <section className="card"><h2>{t.list}</h2>
 {!obligations.length&&<p className="muted">{t.empty}</p>}
 {obligations.map(e=>{
  const remaining=outstanding(e),late=daysUntil(e.due_date,today)<0&&remaining>0;
  const state=e.state==='cancelled'?t.cancelled:remaining<=0?t.completed:late?t.overdue:e.amount_paid>0?t.partial:t.pending;
  return <article className="card" key={e.id} style={{marginBlock:12}}>
    <h3><span translate="no">{e.description}</span></h3><p className="muted"><span translate="no">{e.counterparty}</span> · {e.direction==='receivable'?t.client:t.supplier}</p>
    <p>{t.due}: <time dateTime={e.due_date}>{e.due_date}</time> · {t.state}: <strong>{state}</strong></p>
    <p>{t.total}: <b>{money(e.amount_total)}</b> · {t.applied}: <b>{money(e.amount_paid)}</b> · {t.remaining}: <b>{money(remaining)}</b></p>
    {access.permissions.has('finance.write')&&e.state==='open'&&remaining>0&&<details><summary>{t.payment}</summary>
      <form method="post" action="/api/internal/finance/obligations" style={{display:'grid',gap:12,maxWidth:500}}>
       <input type="hidden" name="action" value="payment"/>
       <input type="hidden" name="obligation_id" value={e.id}/>
       <input type="hidden" name="request_key" value={randomUUID()}/>
       <label>{t.paymentValue}<input type="number" name="amount" min=".01" max={remaining} step=".01" required/></label>
       <label>{t.paymentDate}<input type="date" name="paid_on" defaultValue={today} required/></label>
       <Button variant="secondary" type="submit">{t.paymentAction}</Button>
      </form></details>}
   </article>;
 })}
 <p className="muted">{t.manual}</p></section></main></LocalizedContent>;
}

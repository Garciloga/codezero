import LocalizedContent from '../../components/localization/server';
import {randomUUID} from 'node:crypto';
import {financeEnabled,financeSession} from '../../../lib/finance-access';
import {notFound} from 'next/navigation';
import {redirect} from 'next/navigation';
import {createAdminSupabase} from '../../../lib/admin';
import {financeSummary,type FinanceEntry} from '../../../lib/finance-mx';
import {localeContext} from '../../../lib/localization/server';
import {internalCopy} from '../../../lib/localization/internal';
import {forecastCopy} from '../../../lib/localization/finance-planning';
export default async function Finance({searchParams}:{searchParams:Promise<{month?:string;created?:string}>}){
 if(!financeEnabled())notFound();
 const session=await financeSession();if(!session)redirect('/login');const {access}=session;if(!access.permissions.has('finance.view'))redirect('/internal');
 const locale=(await localeContext()).locale;
 const t=internalCopy(locale),forecast=forecastCopy(locale),params=await searchParams;
 const month=params.month&&/^\d{4}-(0[1-9]|1[0-2])$/.test(params.month)?params.month:new Date().toISOString().slice(0,7);
 const [y,m]=month.split('-').map(Number);
 const end=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
 const {data,error}=await createAdminSupabase().from('finance_entries')
 .select('operation_date,kind,description,amount_net,iva_rate,iva_creditable,retention_code,iva_amount,withheld_isr,withheld_iva,status')
 .gte('operation_date',month+'-01').lt('operation_date',end).order('operation_date',{ascending:false}).limit(501);
 if(error)throw new Error('FINANCE_UNAVAILABLE');
 const limited=(data??[]).length>500,entries=(data??[]).slice(0,500) as FinanceEntry[],s=financeSummary(entries);
 const mxn=(n:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n);
 const metrics=[
 [t.mRevenue,s.revenue],[t.mExpenses,s.costs],[t.mMargin,s.margin],[t.mIVASales,s.ivaTransferred],
 [t.mIVACredit,s.ivaCreditableCandidate],[t.mIVABalance,s.ivaBalanceIndicative],
 // No mostrar tasa de ISR de personas morales en la vista general: el régimen del titular requiere dictamen.
 [t.mISRWithheld,s.isrWithheldForSuppliers],
 [t.mIVAWithheld,s.ivaWithheldForSuppliers],[t.mReceipts,s.grossReceipts],[t.mCashExpenses,s.cashExpenses]
 ] as const;
 return <LocalizedContent><main className="wrap">
 <div className="nav"><div><span className="pill">{t.financeBadge}</span><h1>{t.financeTitle}</h1><p className="muted">{t.financeIntro}</p></div><a className="btn secondary" href="/admin">{t.center}</a></div>
 <section className="card"><p><a className="btn secondary" href="/internal/finance/finops">Gastos y renovaciones</a> <a className="btn" href="/internal/finance/planning">{forecast.title}</a> <a className="btn secondary" href="/internal/finance/cfdi">CFDI y comprobantes</a> <a className="btn secondary" href="/internal/finance/stripe">Conciliación Stripe</a> <a className="btn secondary" href="/internal/finance/alerts">Alertas</a></p><form method="get"><label>{t.period}<input type="month" name="month" defaultValue={month}/></label><button className="btn secondary">{t.query}</button></form>
 {params.created&&<p role="status">{t.saved}</p>}{limited&&<p role="alert">{t.partial}</p>}
 <p><b>{t.taxCaution}</b></p></section>
 <div className="grid grid4">{metrics.map(([label,value])=><div className="card" key={label}><div className="muted">{label}</div><div className="stat">{mxn(value)}</div></div>)}</div>
 {access.permissions.has('finance.write')&&<section className="card"><h2>{t.addEntry}</h2><p>{t.entryIntro}</p>
 <form action="/api/internal/finance/entries" method="post" style={{display:'grid',gap:12,maxWidth:560}}>
 <input type="hidden" name="request_key" value={randomUUID()}/><label>{t.date}<input name="operation_date" type="date" required defaultValue={new Date().toISOString().slice(0,10)}/></label>
 <label>{t.movement}<select name="kind"><option value="income">{t.income}</option><option value="expense">{t.expense}</option></select></label>
 <label>{t.concept}<input name="description" required minLength={3} maxLength={180}/></label>
 <label>{t.baseMXN}<input name="amount_net" type="number" step="0.01" min="0.01" max="999999999" required/></label>
 <label>{t.vat}<select name="iva_rate"><option value="0.16">16%</option><option value="0">{t.vatZero}</option></select></label>
 <label><input type="checkbox" name="iva_creditable" value="1"/>{t.credit}</label>
 <label>{t.retention}<select name="retention_code"><option value="none">{t.none}</option><option value="professional_general">{t.generalRet}</option><option value="professional_resico">{t.resicoRet}</option></select></label>
 <button className="btn">{t.register}</button></form></section>}
 <section className="card"><h2>{t.entries} ({s.entriesCount})</h2><div style={{overflowX:'auto'}}><table><thead><tr><th>{t.date}</th><th>{t.type}</th><th>{t.concept}</th><th>{t.base}</th><th>{t.vat}</th><th>{t.isrWithheld}</th><th>{t.ivaWithheld}</th></tr></thead><tbody>{entries.map((e,i)=><tr key={i}><td>{e.operation_date}</td><td>{e.kind==='income'?t.income:t.expense}</td><td><span translate="no">{e.description}</span></td><td>{mxn(e.amount_net)}</td><td>{mxn(e.iva_amount)}</td><td>{mxn(e.withheld_isr)}</td><td>{mxn(e.withheld_iva)}</td></tr>)}</tbody></table></div>{!entries.length&&<p className="muted">{t.noEntries}</p>}</section>
 <p className="muted">{t.taxSource}</p></main></LocalizedContent>;
}

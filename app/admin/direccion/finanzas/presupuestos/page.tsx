import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../components/localization/server';
import {getServerUser} from '../../../../../lib/supabase-server';
import {requireAdmin,createAdminSupabase} from '../../../../../lib/admin';
import {financeEnabled} from '../../../../../lib/finance-access';
import {supportSession} from '../../../../../lib/support-session';
import {summarizeVendorBudgets,type PaidSupplierInvoice} from '../../../../../lib/owner-vendor-budget';
import styles from '../finance-direction.module.css';
import { Button, TextField } from "../../../../ui";

export const dynamic='force-dynamic';
const mxn=(cents:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(cents/100);
type Contract={id:string;provider:string;service:string;category:string;state:string;currency:string};
type Budget={id:string;contract_id:string;budget_cents:number;version:number};

export default async function Presupuestos({searchParams}:{
 searchParams:Promise<{month?:string;saved?:string}>
}){
 if(!financeEnabled())notFound();
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 if(await supportSession())notFound();
 try{if((await requireAdmin(user.id)).role!=='owner')notFound();}catch{notFound();}
 const search=await searchParams;
 const current=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit'}).format(new Date());
 const month=search.month&&/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(search.month)?search.month:current;
 const [year,mon]=month.split('-').map(Number),end=new Date(Date.UTC(year,mon,1)).toISOString().slice(0,10);
 const admin=createAdminSupabase();
 const [contractData,budgetData,paymentData]=await Promise.all([
  admin.from('finops_contracts').select('id,provider,service,category,state,currency')
   .order('provider').limit(501),
  admin.from('owner_vendor_budgets').select('id,contract_id,budget_cents,version')
   .eq('period',month).limit(501),
  admin.from('finops_payments').select('invoice_id,entry_id,paid_on')
   .gte('paid_on',month+'-01').lt('paid_on',end).limit(501),
 ]);
 if(contractData.error||paymentData.error)throw Error('OWNER_BUDGET_SOURCES_UNAVAILABLE');
 // Production is not migrated until the release gate; fail safely, not with fabricated totals.
 const migrationReady=!budgetData.error;
 if(budgetData.error&&!['42P01','PGRST205'].includes(budgetData.error.code))throw Error('OWNER_BUDGET_SOURCE_UNAVAILABLE');
 const partial=(contractData.data?.length??0)>500||(budgetData.data?.length??0)>500||
  (paymentData.data?.length??0)>500;
 const contracts=(contractData.data??[]).slice(0,500) as Contract[];
 const budgets=(budgetData.data??[]).slice(0,500) as Budget[];
 const byBudget=new Map(budgets.map(b=>[b.contract_id,b]));
 const payments=(paymentData.data??[]).slice(0,500);
 let paid:PaidSupplierInvoice[]=[];
 if(payments.length){
  const [invoiceData,entryData]=await Promise.all([
   admin.from('finops_invoices').select('id,contract_id,base_cents,currency,fx_mxn')
    .in('id',payments.map(p=>p.invoice_id)).limit(501),
   admin.from('finance_entries').select('id,status,kind')
    .in('id',payments.map(p=>p.entry_id)).limit(501),
  ]);
  if(invoiceData.error||entryData.error)throw Error('OWNER_PAID_INVOICES_UNAVAILABLE');
  const valid=new Set((entryData.data??[]).filter(e=>e.status==='confirmed'&&e.kind==='expense').map(e=>e.id));
  const paidIds=new Set(payments.filter(p=>valid.has(p.entry_id)).map(p=>p.invoice_id));
  paid=(invoiceData.data??[]).filter(i=>paidIds.has(i.id));
 }
 const summary=summarizeVendorBudgets(budgets,paid);
 const byPaid=new Map(summary.rows.map(r=>[r.contract_id,r]));
 const complete=migrationReady&&!partial&&summary.unknownFx===0;
 return <LocalizedContent><main className={`wrap admin-workspace ${styles.page}`}>
  <div className={`nav ${styles.heading}`}><div className="gx-heading">
   <p className="gx-eyebrow">Privado · Dirección financiera</p><h1>Presupuestos por proveedor</h1>
   <p className="muted">Compara metas mensuales de gasto con facturas de FinOps pagadas y confirmadas en el libro financiero, siempre antes de IVA.</p>
  </div><Link className="btn secondary" href="/admin/direccion/finanzas">Compromisos y renovaciones</Link></div>
  <form method="get" className={`card ${styles.filter}`}>
   <label>Mes<input name="month" type="month" defaultValue={month}/></label>
   <Button variant="secondary" type="submit">Consultar período</Button>
  </form>
  {!migrationReady&&<p className={`card ${styles.notice}`} role="alert">
   Los presupuestos todavía requieren instalar su tabla segura en este entorno. No se permite guardar ni se muestran importes inventados.
  </p>}
  {partial&&<p className={styles.notice} role="alert">Se superó el máximo de 500 movimientos o proveedores en una consulta. Los totales se ocultan hasta completar la paginación.</p>}
  {search.saved&&<p className={styles.notice} role={search.saved==='verified'?'status':'alert'}>
   {search.saved==='verified'?'Presupuesto guardado y verificado.':
    search.saved==='check'?'El guardado respondió, pero falta verificar el registro. No repitas la operación sin revisar el importe.':
    'No se pudo guardar; revisa versión, permisos y validaciones.'}
  </p>}
  <section className={`grid grid4 ${styles.metrics}`} aria-label="Resumen del presupuesto mensual">
   <article className="card"><div className="muted">Presupuesto del mes</div>
    <div className="stat">{complete?mxn(summary.totalBudgetCents):'—'}</div>
    <small className="muted">Suma de metas registradas, no deuda</small>
   </article>
   <article className="card"><div className="muted">Gasto confirmado vinculado</div>
    <div className="stat">{complete?mxn(summary.totalPaidCents):'—'}</div>
    <small className="muted">Facturas FinOps pagadas, neto MXN</small>
   </article>
   <article className="card"><div className="muted">Diferencia contra meta</div>
    <div className="stat">{complete?mxn(summary.totalBudgetCents-summary.totalPaidCents):'—'}</div>
    <small className="muted">No es efectivo bancario</small>
   </article>
   <article className="card"><div className="muted">Proveedores sin meta</div>
    <div className="stat">{migrationReady&&!partial?String(contracts.filter(c=>!byBudget.has(c.id)).length):'—'}</div>
    <small className="muted">Aún pueden tener gastos registrados</small>
   </article>
  </section>
  {summary.unknownFx>0&&<p className={styles.notice} role="alert">Hay {summary.unknownFx} facturas pagadas sin un tipo de cambio verificable; no se presenta total definitivo.</p>}
  <section className={`card ${styles.section}`}><h2>Control por proveedor</h2>
   <p className="muted">Cada presupuesto se define en MXN, sin impuestos. Los importes pagados proceden de facturas FinOps con asiento confirmado; no incluyen otros gastos manuales o cobros Stripe. Los presupuestos no crean pagos.</p>
   <div className={styles.vendorGrid}>
    {contracts.slice(0,100).map(c=>{
     const b=byBudget.get(c.id),actual=byPaid.get(c.id)?.paidCents??0;
     return <article className={`card ${styles.vendorCard}`} key={c.id}>
      <h3 translate="no">{c.provider}</h3>
      <p translate="no">{c.service}</p>
      <p className="muted">Categoría: {c.category} · Contrato {c.state}</p>
      <p>Meta: <b>{b?mxn(Number(b.budget_cents)):'Sin presupuesto'}</b></p>
      <p>Registrado neto: <b>{partial?'—':mxn(actual)}</b></p>
      {b&&!partial&&<p>Diferencia: <b>{mxn(Number(b.budget_cents)-actual)}</b></p>}
      {migrationReady&&!partial&&<form action="/api/admin/direccion/budgets" method="post" className={styles.vendorForm}>
       <input name="request_key" type="hidden" value={randomUUID()}/>
       <input name="month" type="hidden" value={month}/>
       <input name="contract_id" type="hidden" value={c.id}/>
       <input name="version" type="hidden" value={b?.version??0}/>
       <TextField label="Presupuesto MXN" name="budget_mxn" defaultValue={b?(Number(b.budget_cents)/100).toFixed(2):undefined} isRequired inputMode="decimal" />
       <Button variant="secondary" type="submit">{b?'Actualizar presupuesto':'Definir presupuesto'}</Button>
      </form>}
     </article>;
    })}
   </div>
   {contracts.length>100&&<p role="status">Mostrando 100 de {contracts.length} proveedores. Utiliza FinOps para revisar el resto.</p>}
   {!contracts.length&&<p>No existen contratos de proveedores. Regístralos primero en FinOps.</p>}
   <Link className="btn secondary" href="/internal/finance/finops">Administrar proveedores</Link>
  </section>
  <p className="muted">Sin evidencia de banco no se presenta saldo de caja. Una meta en este panel nunca autoriza pagos ni modifica Stripe. Fuente de ingresos: libro y conciliación por separado.</p>
 </main></LocalizedContent>;
}

import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {createAdminSupabase,requireAdmin} from '../../../../lib/admin';
import {getServerUser} from '../../../../lib/supabase-server';
import {supportSession} from '../../../../lib/support-session';
import {financeEnabled} from '../../../../lib/finance-access';
import {cashPlanning,outstanding,type Obligation} from '../../../../lib/finance-planning';
import {finopsSummary,type FinopsContract} from '../../../../lib/finops';
import styles from './finance-direction.module.css';

export const dynamic='force-dynamic';
const money=(n:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n);
const cents=(n:number)=>money(n/100);
const localDate=()=>new Intl.DateTimeFormat('sv-SE',{
 timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit',
}).format(new Date());

export default async function FinanzasDireccion(){
 if(!financeEnabled())notFound();
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 if(await supportSession())notFound();
 let role='';
 try{role=(await requireAdmin(user.id)).role;}catch{notFound();}
 if(role!=='owner')notFound();

 const today=localDate(),admin=createAdminSupabase();
 const [obligationsResult,contractsResult,talentInvoices,talentRequests]=await Promise.all([
  admin.from('finance_obligations')
   .select('id,direction,counterparty,description,amount_total,amount_paid,due_date,state')
   .order('due_date',{ascending:true}).limit(501),
  admin.from('finops_contracts')
   .select('id,legal_entity,provider,service,category,state,currency,amount_cents,cycle,next_due,fx_mxn,portal_url,approval_reference,version')
   .order('provider',{ascending:true}).limit(501),
  admin.from('talent_employer_service_invoices').select('id,mode,state,currency,amount_cents,tax_cents,total_cents,refunded_cents,request_id').limit(501),
  admin.from('talent_employer_requests').select('id,organization_id,status,quoted_currency,quoted_fee_cents').limit(501),
 ]);
 if(obligationsResult.error||contractsResult.error)throw Error('OWNER_FINANCE_PLAN_UNAVAILABLE');
 const talentAvailable=!talentInvoices.error&&!talentRequests.error;
 const talentPartial=(talentInvoices.data?.length??0)>500||(talentRequests.data?.length??0)>500;
 const talentGroups=new Map<string,{mode:string;currency:string;invoiced:number;tax:number;paid:number;refunds:number;due:number;count:number}>();
 if(talentAvailable&&!talentPartial)for(const row of talentInvoices.data??[]){
  const key=row.mode+':'+row.currency,old=talentGroups.get(key)??{mode:row.mode,currency:row.currency,invoiced:0,tax:0,paid:0,refunds:0,due:0,count:0};
  old.count+=1;
  if(['open','paid','payment_failed','disputed'].includes(row.state)){
   old.invoiced+=Number(row.total_cents??0);
   old.tax+=Number(row.tax_cents??0);
  }
  if(row.state==='paid')old.paid+=Math.max(0,Number(row.total_cents??0)-Number(row.refunded_cents??0));
  if(['open','payment_failed'].includes(row.state))old.due+=Number(row.total_cents??0);
  old.refunds+=Number(row.refunded_cents??0);
  talentGroups.set(key,old);
 }
 const talentActiveCases=(talentRequests.data??[]).filter(x=>['approved','in_progress','shortlist_ready'].includes(x.status)).length;
 const partial=(obligationsResult.data?.length??0)>500||(contractsResult.data?.length??0)>500;
 const obligations=(obligationsResult.data??[]).slice(0,500).map(x=>({
  ...x,amount_total:Number(x.amount_total),amount_paid:Number(x.amount_paid),
 })) as Obligation[];
 const contracts=(contractsResult.data??[]).slice(0,500).map(x=>({
  ...x,amount_cents:Number(x.amount_cents),fx_mxn:x.fx_mxn==null?null:Number(x.fx_mxn),
 })) as FinopsContract[];
 const plan=cashPlanning(obligations,today);
 const providers=finopsSummary(contracts,today);
 const outstandingList=obligations.filter(x=>x.state==='open'&&outstanding(x)>0);
 const overdue=outstandingList.filter(x=>x.due_date<today);
 const soon=outstandingList.filter(x=>x.due_date>=today&&x.due_date<=new Date(Date.parse(today+'T12:00:00Z')+7*86400000).toISOString().slice(0,10));
 const show=(value:string)=>partial?'—':value;
 return <LocalizedContent><main className={`wrap admin-workspace ${styles.page}`}>
  <div className={`nav ${styles.heading}`}>
   <div className="gx-heading"><p className="gx-eyebrow">Solo propietario · Finanzas</p><h1>Compromisos y renovaciones</h1>
    <p className="muted">Planeación desde cuentas por cobrar/pagar y contratos FinOps. Datos registrados; sin conexión bancaria ni pagos automáticos.</p>
   </div>
   <Link className="btn secondary" href="/admin/direccion">Regresar a Dirección</Link>
  </div>
  {partial&&<p className={`card ${styles.notice}`} role="alert">La consulta supera 500 registros en una de las fuentes. Se ocultan los totales para no presentar cifras incompletas.</p>}
  <section className={`grid grid4 ${styles.metrics}`} aria-label="Resumen de compromisos financieros">
   <article className="card"><div className="muted">Pendiente por cobrar</div>
    <div className="stat">{show(money(plan.outstandingReceivable))}</div>
    <small className="muted">Obligaciones abiertas, no efectivo recibido</small>
   </article>
   <article className="card"><div className="muted">Pendiente por pagar</div>
    <div className="stat">{show(money(plan.outstandingPayable))}</div>
    <small className="muted">Deudas registradas aún no liquidadas</small>
   </article>
   <article className="card"><div className="muted">Cobros vencidos</div>
    <div className="stat">{show(money(plan.overdueReceivable))}</div>
    <small className="muted">Cuentas con fecha anterior a {today}</small>
   </article>
   <article className="card"><div className="muted">Pagos vencidos</div>
    <div className="stat">{show(money(plan.overduePayable))}</div>
    <small className="muted">Sin suponer un movimiento bancario</small>
   </article>
  </section>
  <section className={`card ${styles.section}`}>
   <h2>Garciloga Talent · Servicios de headhunting</h2>
   <p className="muted">Cartera propia B2B ligada al CRM. Se separan operaciones reales y de prueba, y MXN de USD para no falsear conversiones ni sumar importes dos veces con cuentas por cobrar generales. Los pagos se reconocen únicamente tras confirmación de Stripe.</p>
   <p><strong>Encargos empresariales activos:</strong> {talentAvailable&&!talentPartial?talentActiveCases:'—'}</p>
   {(!talentAvailable||talentPartial)&&<p role="alert">La información de Talent no está completa o el esquema aún no está disponible. No se muestran totales sin verificar.</p>}
   {talentAvailable&&!talentPartial&&<div className={styles.tableScroll} role="region" aria-label="Facturación de servicios Talent" tabIndex={0}><table>
    <thead><tr><th>Entorno</th><th>Moneda</th><th>Facturas</th><th>Total facturado</th><th>Impuestos según Stripe</th><th>Cobrado neto de reembolsos</th><th>Reembolsos</th><th>Por cobrar</th></tr></thead>
    <tbody>{[...talentGroups.values()].map(x=><tr key={x.mode+x.currency}>
     <td>{x.mode==='live'?'Producción':'Solo pruebas'}</td><td>{x.currency}</td><td>{x.count}</td>
     <td>{new Intl.NumberFormat('es-MX',{style:'currency',currency:x.currency}).format(x.invoiced/100)}</td>
     <td>{new Intl.NumberFormat('es-MX',{style:'currency',currency:x.currency}).format(x.tax/100)}</td>
     <td>{new Intl.NumberFormat('es-MX',{style:'currency',currency:x.currency}).format(x.paid/100)}</td>
     <td>{new Intl.NumberFormat('es-MX',{style:'currency',currency:x.currency}).format(x.refunds/100)}</td>
     <td>{new Intl.NumberFormat('es-MX',{style:'currency',currency:x.currency}).format(x.due/100)}</td>
    </tr>)}</tbody></table></div>}
   {talentAvailable&&!talentPartial&&!talentGroups.size&&<p className="gds-empty-inline">Sin facturas de headhunting registradas todavía.</p>}
   <p className={styles.actions}>
    <Link className="btn secondary" href="/admin/crm/talent/operaciones">Abrir cartera, hitos y cobranza de Talent</Link>
    <Link className="btn secondary" href="/api/admin/crm/talent/finance/export?mode=live">Exportar conciliación LIVE (CSV)</Link>
    <Link className="btn secondary" href="/api/admin/crm/talent/finance/export?mode=test">Exportar comprobantes TEST (CSV)</Link>
   </p>
   <small className="muted">No representa una factura fiscal CFDI ni un saldo bancario. Los impuestos mostrados corresponden al cálculo original de Stripe, sin asignación contable a reembolsos; las disputas y devoluciones requieren revisión y conciliación del proveedor.</small>
  </section>
  <section className={`card ${styles.section}`}>
   <h2>Escenarios de compromisos a 30, 60 y 90 días</h2>
   <p className="muted">Proyección basada únicamente en obligaciones ya registradas. No incluye nuevas ventas, saldos bancarios ni inversiones futuras. Los escenarios son indicativos.</p>
   {!partial&&<div className={styles.tableScroll} role="region" aria-label="Escenarios de compromisos" tabIndex={0}><table>
    <thead><tr><th>Horizonte</th><th>Por cobrar</th><th>Por pagar</th><th>Optimista</th><th>Prudente</th><th>Estrés</th></tr></thead>
    <tbody>{plan.projections.map(p=><tr key={p.days}>
     <td>{p.days} días</td><td>{money(p.predictedIn)}</td><td>{money(p.committedOut)}</td>
     <td>{money(p.optimistic)}</td><td>{money(p.prudent)}</td><td>{money(p.stressed)}</td>
    </tr>)}</tbody>
   </table></div>}
   <Link className="btn secondary" href="/internal/finance/planning">Abrir planeación detallada</Link>
  </section>
  <section className={`grid grid2 ${styles.split}`}>
   <article className={`card ${styles.section}`}>
    <h2>Proveedores y suscripciones operativas</h2>
    <div className="muted">Contratos activos</div><div className="stat">{show(String(providers.activeCount))}</div>
    <p>Equivalente mensual recurrente en MXN: <b>{partial||providers.unknownFX>0||providers.variableCount>0?'Incompleto':cents(providers.monthlyEquivalentCents)}</b></p>
    <p className="muted">Esta normalización mensual es una referencia de costos, NO el importe pagado este mes. Contratos por consumo y conversiones sin tipo de cambio impiden un total completo.</p>
    {(providers.unknownFX>0||providers.unknownDates>0||providers.variableCount>0)&&<p role="alert">Datos pendientes: {providers.unknownFX} sin tipo de cambio, {providers.unknownDates} sin vencimiento, {providers.variableCount} por consumo.</p>}
    <div className={styles.actions}>
     <Link className="btn" href="/admin/direccion/finanzas/presupuestos">Presupuestos por proveedor</Link>
     <Link className="btn secondary" href="/internal/finance/finops">Revisar proveedores</Link>
    </div>
   </article>
   <article className={`card ${styles.section}`}>
    <h2>Renovaciones próximas y vencidas</h2>
    {!providers.alerts.length?<p>Sin alertas de renovación en los próximos 30 días.</p>:
     <ul className={styles.renewals}>{providers.alerts.slice(0,8).map(x=><li key={x.key}>
      <b translate="no">{x.contract.provider}</b> · <span translate="no">{x.contract.service}</span> ·
      {x.days<0?' vencido':x.days===0?' vence hoy':' en '+x.days+' días'} ·
      {x.contract.currency==='USD'?'USD':'MXN'} {new Intl.NumberFormat('es-MX').format(x.contract.amount_cents/100)}
     </li>)}</ul>}
    {providers.alerts.length>8&&<p className="muted">Se muestran las primeras ocho renovaciones.</p>}
   </article>
  </section>
  <section className={`card ${styles.section}`}>
   <h2>Acciones financieras inmediatas</h2>
   <p>{show(String(overdue.length))} obligaciones vencidas y {show(String(soon.length))} con fecha en los próximos siete días. No son cargos ejecutados.</p>
   {!partial&&<div className={styles.tableScroll} role="region" aria-label="Acciones financieras inmediatas" tabIndex={0}><table>
    <thead><tr><th>Contraparte</th><th>Concepto</th><th>Tipo</th><th>Saldo pendiente</th><th>Vencimiento</th></tr></thead>
    <tbody>{[...overdue,...soon].slice(0,10).map(x=><tr key={x.id}>
     <td translate="no">{x.counterparty}</td><td translate="no">{x.description}</td>
     <td>{x.direction==='receivable'?'Cobrar':'Pagar'}</td>
     <td>{money(outstanding(x))}</td><td>{x.due_date}</td>
    </tr>)}</tbody>
   </table></div>}
   {!partial&&!overdue.length&&!soon.length&&<p className="gds-empty-inline">Sin pagos o cobros próximos registrados.</p>}
   <p className="muted">Las obligaciones pueden incluir facturas de proveedores FinOps. Se muestran como fuentes distintas, sin sumarlas dos veces.</p>
  </section>
 </main></LocalizedContent>;
}

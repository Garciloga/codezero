import {buttonClass} from '../../../../ui';
import styles from '../operations.module.css';
import 'server-only';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {timeRecorded} from '../../../../../lib/harkat/headhunting-15';
import '../../crm-premium.css';
import '../../crm-owner-premium.css';
import '../headhunting.css';
import './costos.css';
import { Button, DatePicker, Select, TextField } from "../../../../ui";

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Costos y margen por encargo',robots:{index:false,follow:false},referrer:'no-referrer'};
const kinds:Record<string,string>={sourcing:'Búsqueda e investigación',interviews:'Entrevistas',assessment:'Evaluaciones',provider:'Proveedor externo',advertising:'Publicidad',tools:'Herramientas',travel:'Traslados',other:'Otro costo atribuible'};
const money=(cents:number,currency:string)=>new Intl.NumberFormat('es-MX',{style:'currency',currency}).format(cents/100);
const fmt=(date:string)=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(new Date(date));
export default async function CaseCostAccounting({searchParams}:{searchParams:Promise<{case?:string;result?:string}>}){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const db=createAdminSupabase();
 const {case:caseId,result}=await searchParams;
 if(!caseId||!isUuid(caseId))notFound();
 const [request,orgs,costs,invoices,activities]=await Promise.all([
  db.from('talent_employer_requests').select('id,organization_id,position_title,status,quoted_currency,quoted_fee_cents').eq('id',caseId).maybeSingle(),
  db.from('organizations').select('id,name').limit(800),
  db.from('talent_employer_case_costs').select('id,kind,description,amount_cents,currency,incurred_on,created_at,voided_at').eq('request_id',caseId).order('created_at',{ascending:false}).limit(800),
  db.from('talent_employer_service_invoices').select('id,mode,state,currency,amount_cents,tax_cents,total_cents,refunded_cents,created_at').eq('request_id',caseId).order('created_at',{ascending:false}).limit(800),
  db.from('talent_employer_case_activities').select('request_id,minutes_spent,status').eq('request_id',caseId).limit(1200)
 ]);
 if(request.error||orgs.error||!request.data)notFound();
 const engagement=request.data;
 const currency=engagement.quoted_currency==='USD'?'USD':'MXN';
 const company=(orgs.data??[]).find(o=>o.id===engagement.organization_id)?.name??'Empresa';
 const complete=!costs.error&&!invoices.error;
 const posted=(costs.data??[]).filter(x=>!x.voided_at);
 const paid=(invoices.data??[]).filter(x=>x.mode==='live'&&x.state==='paid');
 const refunds=(invoices.data??[]).some(x=>x.mode==='live'&&Number(x.refunded_cents??0)>0);
 const sameCurrency=posted.every(x=>x.currency===currency)&&paid.every(x=>x.currency===currency);
 const amountsVerified=paid.every(x=>Number.isSafeInteger(Number(x.amount_cents))&&Number(x.amount_cents)>=0);
 const fullData=complete&&(costs.data??[]).length<800&&(invoices.data??[]).length<800;
 const canEstimate=fullData&&!refunds&&sameCurrency&&amountsVerified&&posted.length>0&&paid.length>0;
 const costTotal=posted.filter(x=>x.currency===currency).reduce((a,x)=>a+Number(x.amount_cents),0);
 const netCollected=paid.filter(x=>x.currency===currency).reduce((a,x)=>a+Number(x.amount_cents),0);
 const provisionalMargin=netCollected-costTotal;
 const minutes=activities.error||activities.data?.length===1200?null:timeRecorded(activities.data??[]);
 return <main className={`wrap crm-x crm-owner-ui harkat-headhunter hh-costs ${styles.page}`}>
  <header className={`hh-hero ${styles.hero}`}><div className="gx-heading"><p className="gx-eyebrow">HARKAT · FINANZAS POR ENCARGO · PROPIETARIO</p><h1>Costos y margen provisional</h1>
   <p><strong translate="no">{company}</strong> · {engagement.position_title}</p>
   <p>Solo costos directamente atribuibles a esta búsqueda. El margen es operativo y provisional, nunca utilidad fiscal ni saldo bancario.</p></div>
   <nav className={styles.nav} aria-label="Secciones relacionadas"><Link className={buttonClass({variant:'secondary'})} href="/admin/crm/headhunting">Cartera de empresas</Link><Link className={buttonClass({variant:'secondary'})} href={'/admin/crm/talent/operaciones?case='+caseId}>Operación Talent</Link><Link className={buttonClass({variant:'secondary'})} href="/admin/direccion/finanzas">Finanzas</Link><Link className={buttonClass({variant:'secondary'})} href={'/admin/crm/headhunting/operador?case='+caseId}>Briefing y tiempos</Link></nav></header>
  {result&&<p role="status" className="hh-cost-note">{result==='saved'?'Costo documentado y guardado.':result==='voided'?'Registro anulado sin eliminar su historial.':'Revisa el registro.'}</p>}
  {!complete?<section className="crm-card"><h2>Fuente de costos o facturación no disponible</h2><p>No se muestran márgenes cuando faltan datos. Comprueba la migración y los permisos del entorno.</p></section>:
  <>
   <section className={`hh-cost-kpis ${styles.metrics}`} aria-label="Resumen de costos y margen">
    <article><span>Costos documentados, sin IVA</span><strong>{money(costTotal,currency)}</strong><small>{posted.length} registros vigentes · no incluye costos aún no capturados</small></article>
    <article><span>Base neta de facturas LIVE pagadas</span><strong>{money(netCollected,currency)}</strong><small>Sin IVA; estado Stripe pagado, liquidación bancaria no comprobada</small></article>
    <article><span>Margen operativo provisional</span><strong>{canEstimate?money(provisionalMargin,currency):'No calculable'}</strong><small>{canEstimate?'Ingresos netos pagados menos costos capturados; no incluye comisiones sin documentar':'Requiere costos reales, facturas pagadas, misma moneda y cero reembolsos pendientes de conciliar'}</small></article>
    <article><span>Tiempo operativo realmente registrado</span><strong>{minutes==null?'No verificable':Math.floor(minutes/60)+' h '+minutes%60+' min'}</strong><small>No se convierte automáticamente en costo. Registra los costos reales por separado.</small></article>
   </section>
   {(!fullData||refunds||!sameCurrency)&&<p role="alert" className="hh-cost-note">No se calcula margen si existe una fuente truncada, reembolso a conciliar o mezcla de monedas. Verifica Finanzas antes de emitir reportes.</p>}
   <section className={`crm-card hh-cost-entry ${styles.panel}`}><h2>Registrar costo real</h2>
    <p>Captura únicamente gastos efectivamente incurridos (sin IVA) y relacionados con este encargo. Los cambios se corrigen anulando el registro anterior, no sobrescribiéndolo.</p>
    <form className={styles.costForm} action="/api/admin/crm/headhunting/costs" method="post">
     <input type="hidden" name="action" value="add"/><input type="hidden" name="requestId" value={caseId}/>
     <Select label="Tipo de costo" name="kind" mark="required" options={[...Object.entries(kinds).map(([key,label]) => ({ id: String(key), label: String(label) }))]} />
     <TextField label="Descripción" name="description" maxLength={350} minLength={8} placeholder="Ej. 2 entrevistas de filtro realizadas" isRequired />
     <label>Importe neto en {currency}<input name="amount" type="number" min="0.01" max="999999999" step="0.01" required/></label>
     <input type="hidden" name="currency" value={currency}/>
     <DatePicker label="Fecha del costo" name="incurredOn" defaultValue={new Date().toISOString().slice(0,10)} mark="required" />
     <Button variant="secondary" type="submit">Registrar costo</Button>
    </form>
   </section>
   <section className={`crm-card hh-cost-ledger ${styles.panel}`}><h2>Libro privado del encargo</h2>
    {!(costs.data??[]).length?<p>Sin costos registrados: el margen no se puede estimar sin una base de gastos documentada.</p>:
     <div className={`hh-cost-table ${styles.tableScroll}`} role="region" aria-label="Costos registrados del encargo" tabIndex={0}><table><thead><tr><th scope="col">Fecha</th><th scope="col">Concepto</th><th scope="col">Descripción</th><th scope="col">Importe neto</th><th scope="col">Estado</th><th scope="col">Acción</th></tr></thead>
      <tbody>{(costs.data??[]).map(item=><tr key={item.id}>
       <td>{fmt(item.incurred_on)}</td><td>{kinds[item.kind]??item.kind}</td><td>{item.description}</td>
       <td>{money(Number(item.amount_cents),item.currency)}</td><td>{item.voided_at?'Anulado':'Vigente'}</td>
       <td>{item.voided_at?'—':<form action="/api/admin/crm/headhunting/costs" method="post">
        <input type="hidden" name="action" value="void"/><input type="hidden" name="requestId" value={caseId}/><input type="hidden" name="costId" value={item.id}/>
        <button type="submit" className="hh-void">Anular</button></form>}</td>
      </tr>)}</tbody></table></div>}
   </section>
   <p className="hh-cost-note">La facturación de Stripe utiliza importes e impuestos originales; aquí solo se consulta. Para rentabilidad definitiva se requiere conciliar reembolsos, comisiones de pasarela, pagos a terceros, costos laborales y tipo de cambio; el registro no emite CFDI ni altera Finanzas.</p>
  </>}
 </main>;
}

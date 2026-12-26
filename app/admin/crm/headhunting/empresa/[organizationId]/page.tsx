import 'server-only';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {ArrowUpRight,AlertTriangle,ClipboardCheck,FileText,Wallet,UsersRound} from 'lucide-react';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {headhuntingSignal} from '../../../../../../lib/harkat/headhunting-signal';
import '../../../crm-premium.css';
import '../../../crm-owner-premium.css';
import '../../headhunting.css';
import './empresa.css';
import '../../head-operations.css';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Informe interno por cliente',robots:{index:false,follow:false},referrer:'no-referrer'};
const money=(cents:number,currency:string)=>new Intl.NumberFormat('es-MX',{style:'currency',currency}).format(cents/100);
const date=(iso:string|null|undefined)=>iso?new Intl.DateTimeFormat('es-MX',{day:'2-digit',month:'short',year:'numeric',timeZone:'America/Mexico_City'}).format(new Date(iso)):'Sin fecha';
const readable:Record<string,string>={requested:'Pendiente de cotización',quoted:'Propuesta en revisión',approved:'Servicio aprobado',in_progress:'Búsqueda activa',shortlist_ready:'Shortlist preparada',completed:'Concluido',canceled:'Cancelado',rejected:'Rechazado'};

export default async function PrivateCompanyReport({params}:{params:Promise<{organizationId:string}>}){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const {organizationId}=await params;
 if(!isUuid(organizationId))notFound();
 const db=createAdminSupabase();
 const [company,requests]=await Promise.all([
  db.from('organizations').select('id,name').eq('id',organizationId).maybeSingle(),
  db.from('talent_employer_requests').select('id,organization_id,position_title,status,openings,quoted_fee_cents,quoted_currency,created_at')
   .eq('organization_id',organizationId).order('created_at',{ascending:false}).limit(500)
 ]);
 if(company.error||requests.error)throw Error('HARKAT_PRIVATE_REPORT_UNAVAILABLE');
 if(!company.data)notFound();
 const cases=requests.data??[];
 const ids=cases.map(x=>x.id);
 const scoped=ids.length?ids:['00000000-0000-4000-8000-000000000000'];
 const [links,agreements,invoices,activities,evidence,costs]=await Promise.all([
  db.from('talent_employer_candidate_links').select('request_id,consent_status,published_at').in('request_id',scoped).limit(1500),
  db.from('talent_employer_service_agreements').select('request_id,status').in('request_id',scoped).limit(1500),
  db.from('talent_employer_service_invoices').select('request_id,mode,state,currency,amount_cents,refunded_cents').in('request_id',scoped).limit(1500),
  db.from('talent_employer_case_activities').select('request_id,summary,next_step,status,due_at').in('request_id',scoped).limit(1500),
  db.from('talent_employer_case_evidence').select('request_id,reviewed_at').in('request_id',scoped).limit(1500),
  db.from('talent_employer_case_costs').select('request_id,amount_cents,currency,voided_at').in('request_id',scoped).limit(1500)
 ]);
 const sources=[links,agreements,invoices,activities,evidence,costs];
 if(sources.some(s=>s.error))return <main className="wrap harkat-headhunter"><header className="gx-heading"><h1>Informe privado de cliente</h1></header>
  <p role="alert">Alguna fuente no está disponible; se bloqueó el informe para evitar cifras incompletas.</p>
  <Link href="/admin/crm/headhunting">Volver a Harkat</Link></main>;
 const listed=links.data??[],contracts=agreements.data??[],charges=invoices.data??[],tasks=activities.data??[],proof=evidence.data??[],expenses=costs.data??[];
 const complete=cases.length<500&&sources.every(s=>(s.data??[]).length<1500);
 const published=(id:string)=>listed.filter(x=>x.request_id===id&&x.consent_status==='accepted'&&!!x.published_at).length;
 const signals=cases.map(c=>({c,signal:headhuntingSignal(c,contracts,charges,tasks,published(c.id))})).sort((a,b)=>b.signal.priority-a.signal.priority);
 const urgent=signals.filter(x=>x.signal.priority===3).length;
 const attention=signals.filter(x=>x.signal.priority===2).length;
 const due=tasks.filter(t=>t.status!=='completed'&&t.due_at&&Date.parse(t.due_at)<=Date.now()+7*86400000)
  .sort((a,b)=>Date.parse(a.due_at??'')-Date.parse(b.due_at??''));
 const live=charges.filter(x=>x.mode==='live');
 const paid=live.filter(x=>x.state==='paid');
 const actual=expenses.filter(x=>!x.voided_at);
 const currencies=[...new Set([...paid.map(x=>x.currency),...actual.map(x=>x.currency)])];
 const refunds=live.some(x=>Number(x.refunded_cents??0)>0);
 const validAmounts=paid.every(x=>Number.isSafeInteger(Number(x.amount_cents))&&Number(x.amount_cents)>=0)
  &&actual.every(x=>Number.isSafeInteger(Number(x.amount_cents))&&Number(x.amount_cents)>0);
 const marginReady=complete&&paid.length>0&&actual.length>0&&currencies.length===1&&!refunds&&validAmounts;
 const margin=marginReady?paid.reduce((n,x)=>n+Number(x.amount_cents),0)-actual.reduce((n,x)=>n+Number(x.amount_cents),0):null;
 return <main className="wrap crm-x crm-owner-ui harkat-headhunter hh-company-report head-operations">
  <header className="hh-hero"><div className="gx-heading"><p className="gx-eyebrow">HARKAT · INFORME EJECUTIVO INTERNO · SOLO PROPIETARIO</p><h1 translate="no">{company.data.name}</h1>
   <p>Estado del servicio de headhunting, seguimiento, revisión y cobro. No contiene identidades ni dictámenes de candidatos.</p>
   <p className="hh-report-date">Consulta del {date(new Date().toISOString())} · datos operativos actuales, sin firma ni certificación contable.</p></div>
   <nav aria-label="Navegación interna"><Link href="/admin/crm/headhunting">Volver al centro</Link><Link href="/admin/crm/talent/operaciones">Mesa Talent</Link></nav>
  </header>
  <nav className="head-operations-jumps" aria-label="Secciones del informe"><a href="#indicadores">Indicadores</a><a href="#prioridades">Prioridades y facturación</a><a href="#encargos">Encargos</a></nav>
  {!complete&&<p role="alert" className="hh-report-warning">El informe supera un límite de lectura: es una vista parcial. No utilizar los totales para cierre contable ni presentación externa.</p>}
  <section id="indicadores" className="hh-report-numbers" aria-label="Indicadores de servicio">
   <article><FileText aria-hidden="true"/><strong>{cases.length}</strong><span>Encargos registrados</span></article>
   <article><UsersRound aria-hidden="true"/><strong>{listed.filter(x=>x.consent_status==='accepted'&&!!x.published_at).length}</strong><span>Presentaciones con consentimiento registrado; verificar vigencia antes de volver a compartir</span></article>
   <article><ClipboardCheck aria-hidden="true"/><strong>{proof.filter(x=>!!x.reviewed_at).length}</strong><span>Evidencias revisadas internamente</span></article>
   <article><Wallet aria-hidden="true"/><strong>{paid.length}</strong><span>Facturas LIVE con estado pagado, no necesariamente liquidadas</span></article>
  </section>
  <section id="prioridades" className="hh-report-panels">
   <article className="crm-card"><h2><AlertTriangle size={18}/> Prioridades de servicio</h2>
    <p><strong>{urgent}</strong> encargos con intervención prioritaria · <strong>{attention}</strong> necesitan seguimiento.</p>
    {due.length?<><h3>Próximos vencimientos y atrasos</h3><ul>{due.slice(0,12).map((t,i)=><li key={t.request_id+'-'+i}><strong>{date(t.due_at)}</strong> · {t.next_step||t.summary||'Actividad programada'}<Link href={'/admin/crm/talent/operaciones?case='+encodeURIComponent(t.request_id)}>Abrir caso</Link></li>)}</ul></>:<p className="gds-empty-inline">No hay seguimientos con fecha en los próximos siete días dentro de las fuentes consultadas.</p>}
   </article>
   <article className="crm-card"><h2><Wallet size={18}/> Comercial y facturación</h2>
    <p><strong>{contracts.filter(x=>x.status==='accepted').length}</strong> acuerdos aceptados · <strong>{contracts.filter(x=>x.status==='proposed').length}</strong> propuestas pendientes.</p>
    <p><strong>{live.filter(x=>x.state==='open').length}</strong> facturas LIVE abiertas · <strong>{live.filter(x=>['payment_failed','disputed'].includes(x.state)).length}</strong> cobros fallidos o disputados.</p>
    <h3>Margen operativo provisional</h3>
    <p className="hh-report-margin">{margin!=null?money(margin,currencies[0]):'No calculable'}</p>
    <p>Solo facturas LIVE pagadas menos costos capturados en la misma moneda y sin reembolsos. No incluye costos no registrados, comisiones sin conciliar, IVA ni conciliación bancaria.</p>
   </article>
  </section>
  <section id="encargos" className="crm-card hh-report-cases"><h2>Encargos y acciones</h2>
   {signals.length===0?<p>Esta empresa todavía no registra una búsqueda de talento.</p>:
   <div className="hh-report-scroll"><table><thead><tr><th>Posición</th><th>Estado</th><th>Plazas</th><th>Prioridad</th><th>Presentaciones</th><th>Operación</th></tr></thead>
    <tbody>{signals.map(({c,signal})=><tr key={c.id}><td><strong>{c.position_title}</strong><small>Solicitado el {date(c.created_at)}</small></td>
     <td>{readable[c.status]??c.status}</td><td>{c.openings}</td>
     <td><span className={'hh-light hh-'+signal.tone}>{signal.reason}</span></td>
     <td>{published(c.id)}</td>
     <td><Link href={'/admin/crm/talent/operaciones?case='+encodeURIComponent(c.id)}>Talent <ArrowUpRight size={13}/></Link>
      <Link href={'/admin/crm/evaluaciones?case='+encodeURIComponent(c.id)}>Evaluaciones</Link>
      <Link href={'/admin/crm/headhunting/costos?case='+encodeURIComponent(c.id)}>Costos</Link></td></tr>)}</tbody></table></div>}
  </section>
  <p className="hh-data-note">Privado de Garciloga, no compartible como portal del empleador. Las cifras son de lectura y no alteran Stripe, contratos, consentimiento ni evaluación humana. Imprime desde el navegador únicamente para archivo interno autorizado.</p>
 </main>;
}

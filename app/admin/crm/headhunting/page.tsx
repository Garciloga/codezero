import 'server-only';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {AlertTriangle,ArrowUpRight,Building2,CalendarClock,ClipboardCheck,Wallet,UsersRound} from 'lucide-react';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsStaff} from '../../../../lib/operations-server';
import {supportSession} from '../../../../lib/support-session';
import '../crm-premium.css';
import '../crm-owner-premium.css';
import './headhunting.css';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Centro de negocios de Headhunting',robots:{index:false,follow:false},referrer:'no-referrer'};
type Case={id:string;organization_id:string;position_title:string;status:string;openings:number;quoted_fee_cents:number|null;quoted_currency:string|null;created_at:string};
type Signal={tone:'red'|'amber'|'green';reason:string;priority:number};
const active=new Set(['requested','quoted','approved','in_progress','shortlist_ready']);
const statusName:Record<string,string>={requested:'Por cotizar',quoted:'Propuesta enviada',approved:'Servicio aprobado',in_progress:'En búsqueda',shortlist_ready:'Shortlist disponible',completed:'Concluido',canceled:'Cancelado',rejected:'Rechazado'};
const fmt=(iso:string)=>new Intl.DateTimeFormat('es-MX',{day:'2-digit',month:'short',year:'numeric',timeZone:'America/Mexico_City'}).format(new Date(iso));
const money=(value:number,currency:string)=>new Intl.NumberFormat('es-MX',{style:'currency',currency}).format(value/100);

/** Indicador operativo de tareas, nunca evaluación automática de candidatos. */
function signalFor(c:Case,agreements:{request_id:string;status:string}[],invoices:{request_id:string;state:string;mode:string}[],activities:{request_id:string;status:string;due_at:string|null}[],presented:number):Signal {
 const inv=invoices.filter(i=>i.request_id===c.id&&i.mode==='live');
 if(inv.some(i=>['payment_failed','disputed'].includes(i.state)))return {tone:'red',reason:'Cobranza fallida o en disputa',priority:3};
 if(activities.some(a=>a.request_id===c.id&&a.due_at&&Date.parse(a.due_at)<Date.now()&&a.status!=='completed'))
   return {tone:'red',reason:'Seguimiento vencido',priority:3};
 if(c.status==='requested'&&Date.now()-Date.parse(c.created_at)>86400000)return {tone:'red',reason:'Solicitud sin cotizar por más de 24 horas',priority:3};
 if(c.status==='requested')return {tone:'amber',reason:'Nueva solicitud por cotizar',priority:2};
 if(c.status==='quoted')return {tone:'amber',reason:'Esperando aceptación de propuesta',priority:2};
 if(c.status==='approved'&&!agreements.some(a=>a.request_id===c.id&&a.status==='accepted'))
   return {tone:'amber',reason:'Verificar acuerdo de servicio',priority:2};
 if(inv.some(i=>i.state==='open'))return {tone:'amber',reason:'Factura LIVE pendiente de cobro',priority:2};
 if(c.status==='in_progress'&&presented===0)return {tone:'amber',reason:'Búsqueda sin candidatos presentados',priority:2};
 return {tone:'green',reason:active.has(c.status)?'Sin alertas detectadas':'Servicio sin seguimiento operativo abierto',priority:1};
}
export default async function HeadhuntingBusinessCenter({searchParams}:{searchParams:Promise<{company?:string}>}){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const db=createAdminSupabase();
 const [companies,requests,crm,links,agreements,invoices,activities,evidence]=await Promise.all([
  db.from('organizations').select('id,name').order('name').limit(800),
  db.from('talent_employer_requests').select('id,organization_id,position_title,status,openings,quoted_fee_cents,quoted_currency,created_at').order('created_at',{ascending:false}).limit(500),
  db.from('crm_accounts').select('id,organization_id,next_step,next_step_at,stage').not('organization_id','is',null).limit(800),
  db.from('talent_employer_candidate_links').select('request_id,consent_status,published_at').limit(1500),
  db.from('talent_employer_service_agreements').select('request_id,status').limit(1000),
  db.from('talent_employer_service_invoices').select('request_id,mode,state,currency,total_cents,refunded_cents').limit(1500),
  db.from('talent_employer_case_activities').select('request_id,status,due_at,next_step,summary').order('due_at',{ascending:true}).limit(1500),
  db.from('talent_employer_case_evidence').select('request_id,reviewed_at,share_approved').limit(1500)
 ]);
 if([companies,requests,crm,links,agreements,invoices,activities,evidence].some(r=>r.error))
  return <main className="wrap harkat-headhunter"><h1>Centro de negocios · Headhunting</h1><p role="alert">No se pueden consultar todas las fuentes en este entorno. No mostramos cifras parciales que puedan confundirse con el estado real de un cliente.</p><Link href="/admin/crm">Volver a Harkat</Link></main>;
 const cases=(requests.data??[]) as Case[];
 const orgs=companies.data??[];
 const accounts=crm.data??[];
 const linksData=links.data??[];
 const agreementsData=agreements.data??[];
 const invoicesData=invoices.data??[];
 const acts=activities.data??[];
 const evidenceData=evidence.data??[];
 const {company}=await searchParams;
 const validOrg=orgs.some(o=>o.id===company)?company:undefined;
 const orgSet=new Set([...cases.map(c=>c.organization_id),...accounts.map(a=>a.organization_id).filter((id):id is string=>!!id)]);
 const allCompanies=orgs.filter(o=>orgSet.has(o.id));
 const rows=allCompanies.filter(o=>!validOrg||o.id===validOrg).map(o=>{
  const own=cases.filter(c=>c.organization_id===o.id);
  const ownIds=new Set(own.map(c=>c.id));
  const presented=(id:string)=>linksData.filter(l=>l.request_id===id&&l.consent_status==='accepted'&&!!l.published_at).length;
  const signs=own.map(c=>({case:c,signal:signalFor(c,agreementsData,invoicesData,acts,presented(c.id))})).sort((a,b)=>b.signal.priority-a.signal.priority);
  const maxPriority=Math.max(1,...signs.map(x=>x.signal.priority));
  const upcoming=acts.filter(a=>ownIds.has(a.request_id)&&a.status!=='completed'&&!!a.due_at).sort((a,b)=>Date.parse(a.due_at??'')-Date.parse(b.due_at??''))[0];
  const crmDue=accounts.filter(a=>a.organization_id===o.id&&a.next_step_at).sort((a,b)=>Date.parse(a.next_step_at??'')-Date.parse(b.next_step_at??''))[0];
  const invoicesFor=invoicesData.filter(i=>ownIds.has(i.request_id)&&i.mode==='live');
  return {org:o,cases:signs,presented:own.reduce((sum,c)=>sum+presented(c.id),0),
   reviewed:evidenceData.filter(e=>ownIds.has(e.request_id)&&!!e.reviewed_at).length,
   openInvoices:invoicesFor.filter(i=>['open','payment_failed','disputed'].includes(i.state)).length,
   paidInvoices:invoicesFor.filter(i=>i.state==='paid').length,
   proposed:agreementsData.filter(a=>ownIds.has(a.request_id)&&a.status==='proposed').length,
   accepted:agreementsData.filter(a=>ownIds.has(a.request_id)&&a.status==='accepted').length,
   upcoming:upcoming?{text:upcoming.next_step||upcoming.summary||'Seguimiento de candidato',at:upcoming.due_at}:crmDue?{text:crmDue.next_step||'Seguimiento comercial',at:crmDue.next_step_at}:null,
   maxPriority
  };
 }).sort((a,b)=>b.maxPriority-a.maxPriority||a.org.name.localeCompare(b.org.name,'es'));
 const red=rows.filter(x=>x.maxPriority===3).length;
 const amber=rows.filter(x=>x.maxPriority===2).length;
 return <main className="wrap crm-x crm-owner-ui harkat-headhunter">
  <header className="hh-hero"><div><span className="crm-eyebrow">PRIVADO · SOLO PROPIETARIO</span><h1>Centro de negocios de Headhunting</h1>
   <p>Una vista empresarial del circuito Harkat → Talent → Evaluaciones. Semáforo basado en solicitudes, seguimientos y cobranza reales, no en decisiones automatizadas de contratación.</p></div>
   <nav aria-label="Secciones relacionadas"><Link href="/admin/crm">Harkat</Link><Link href="/admin/crm/talent/operaciones">Talent · Mesa privada</Link><Link href="/admin/crm/evaluaciones">Evaluaciones</Link></nav>
  </header>
  <section className="hh-kpis" aria-label="Resumen del centro">
   <article><Building2 aria-hidden="true"/><strong>{allCompanies.length}</strong><span>Empresas con actividad comercial o Talent</span></article>
   <article><AlertTriangle aria-hidden="true"/><strong>{red}</strong><span>Empresas con intervención prioritaria {validOrg?'en vista filtrada':''}</span></article>
   <article><CalendarClock aria-hidden="true"/><strong>{amber}</strong><span>Empresas con seguimiento requerido</span></article>
   <article><ClipboardCheck aria-hidden="true"/><strong>{cases.filter(c=>active.has(c.status)).length}</strong><span>Encargos abiertos en la cartera consultada</span></article>
  </section>
  <form method="get" className="hh-filter"><label htmlFor="hh-company">Empresa cliente</label>
   <select name="company" id="hh-company" defaultValue={validOrg??''}><option value="">Todas las empresas</option>{allCompanies.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>
   <button type="submit">Aplicar filtro</button><Link href="/admin/crm/headhunting">Limpiar</Link>
  </form>
  {cases.length===500||linksData.length===1500||acts.length===1500||invoicesData.length===1500?<p role="alert" className="hh-data-note">La cartera supera el límite de esta vista resumida. Abre los expedientes para consultar los registros restantes; los totales no deben utilizarse como cierre contable.</p>:null}
  {rows.length===0?<section className="crm-card"><h2>Sin clientes con solicitudes o CRM vinculados</h2><p>Las empresas aparecen al relacionar su cuenta comercial o solicitar un servicio Talent.</p></section>:
   <section className="hh-companies" aria-label="Cartera por empresa cliente">{rows.map(row=><article key={row.org.id} className="crm-card hh-company">
    <div className="hh-company-head"><div><span className="crm-eyebrow">CLIENTE EMPRESARIAL</span><h2 translate="no">{row.org.name}</h2><p>{row.cases.length} solicitudes · {row.accepted} acuerdos aceptados · {row.proposed} propuestos</p></div>
     <span className={'hh-light hh-'+(row.maxPriority===3?'red':row.maxPriority===2?'amber':'green')}>{row.maxPriority===3?'Intervención prioritaria':row.maxPriority===2?'Requiere seguimiento':'Sin alertas'}</span></div>
    <div className="hh-company-metrics">
     <span><UsersRound size={17} aria-hidden="true"/> <b>{row.presented}</b> candidatos presentados con consentimiento</span>
     <span><ClipboardCheck size={17} aria-hidden="true"/> <b>{row.reviewed}</b> evidencias revisadas</span>
     <span><Wallet size={17} aria-hidden="true"/> <b>{row.openInvoices}</b> facturas LIVE por cobrar</span>
     <span><Wallet size={17} aria-hidden="true"/> <b>{row.paidInvoices}</b> facturas LIVE pagadas (no necesariamente liquidadas en banco)</span>
    </div>
    <p className="hh-profit"><strong>Rentabilidad:</strong> No calculable sin costos atribuibles y conciliación. Las cotizaciones no son ingresos.</p>
    {row.upcoming&&<p className="hh-next"><CalendarClock size={17} aria-hidden="true"/><strong>Próximo seguimiento:</strong> {row.upcoming.text} {row.upcoming.at?'· '+fmt(row.upcoming.at):''}</p>}
    {row.cases.length?<div className="hh-cases">{row.cases.map(({case:c,signal})=><div key={c.id} className="hh-case">
      <div><span className={'hh-light hh-'+signal.tone}>{signal.tone==='red'?'Rojo':signal.tone==='amber'?'Ámbar':'Verde'}</span>
       <strong>{c.position_title}</strong><p>{statusName[c.status]??c.status} · {c.openings} plaza(s) · {signal.reason}</p>
       <small>Propuesta: {c.quoted_fee_cents!=null&&c.quoted_currency?money(c.quoted_fee_cents,c.quoted_currency)+' antes de impuestos':'sin cotizar'}</small>
      </div><nav aria-label={'Acciones de '+c.position_title}>
       <Link href={'/admin/crm/talent/operaciones?case='+encodeURIComponent(c.id)}>Gestionar Talent <ArrowUpRight size={14} aria-hidden="true"/></Link>
       <Link href={'/admin/crm/evaluaciones?case='+encodeURIComponent(c.id)}>Ver evaluaciones <ArrowUpRight size={14} aria-hidden="true"/></Link>
      </nav>
     </div>)}</div>:<p>Cliente registrado en Harkat, todavía sin encargos de headhunting.</p>}
   </article>)}</section>}
  <p className="hh-data-note">El semáforo prioriza pagos fallidos, seguimiento vencido y solicitudes sin cotizar en 24 h; las alertas ámbar señalan aceptación, contrato, shortlist o facturas abiertas. Ningún indicador modifica automáticamente el expediente. No hay bolsa de trabajo ni inscripción pública de candidatos.</p>
 </main>;
}

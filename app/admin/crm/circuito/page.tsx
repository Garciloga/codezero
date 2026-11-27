import 'server-only';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {AlertCircle,ArrowUpRight,BadgeCheck,BriefcaseBusiness,Building2,ClipboardCheck,FileSignature,Mail,ReceiptText,ShieldCheck,Wallet} from 'lucide-react';
import {operationsStaff} from '../../../../lib/operations-server';
import {supportSession} from '../../../../lib/support-session';
import {createAdminSupabase} from '../../../../lib/admin';
import '../crm-premium.css';
import '../crm-owner-premium.css';
import './circuito.css';
import '../crm-core.css';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Circuito comercial',robots:{index:false,follow:false}};

async function countRows(query:PromiseLike<{count:number|null;error:unknown}>):Promise<number|null>{
 try{const result=await query;return result.error?null:result.count;}catch{return null;}
}
const qty=(n:number|null)=>n===null?'—':new Intl.NumberFormat('es-MX').format(n);
type Metric={label:string;count:number|null;description:string;href:string;link:string;critical?:boolean};
function MetricCard({metric}:{metric:Metric}){
 return <article className={'harkat-metric'+(metric.critical?' harkat-alert':'')}>
  <div className="harkat-metric-top"><strong>{metric.label}</strong>{metric.critical?<AlertCircle size={18} aria-hidden="true"/>:null}</div>
  <div className="harkat-metric-value">{qty(metric.count)}</div>
  <p>{metric.count===null?'No se pudo consultar esta fuente. '+metric.description:metric.description}</p>
  <Link prefetch={false} href={metric.href}>{metric.link} <ArrowUpRight size={15} aria-hidden="true"/></Link>
 </article>;
}
function Section({id,title,description,children,icon:Icon}:{id:string;title:string;description:string;children:React.ReactNode;icon:typeof BriefcaseBusiness}){
 return <section id={id} className="crm-card harkat-section" aria-label={title}>
  <header className="harkat-section-header"><span className="harkat-section-icon"><Icon size={22} aria-hidden="true"/></span><div><h2>{title}</h2><p>{description}</p></div></header>
  <div className="harkat-metrics">{children}</div>
 </section>;
}

/** Solo propietario. Estado leído de registros de producción: ningún cobro,
 * mensaje, factura ni acuerdo se crea desde esta pantalla. */
export default async function CommercialCircuitPage(){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const db=createAdminSupabase();
 const [
  prospects,activeDeals,newRequests,activeTalent,agreementsPending,agreementsAccepted,
  milestonesApproved,liveInvoicesOpen,liveInvoicesPaid,subscriptionsActive,subscriptionsDue,
  emailPending,emailIssues,emailDelivered,contractsActive
 ]=await Promise.all([
  countRows(db.from('crm_accounts').select('id',{count:'exact',head:true}).in('stage',['lead','contacted'])),
  countRows(db.from('crm_accounts').select('id',{count:'exact',head:true}).in('stage',['demo','proposal'])),
  countRows(db.from('talent_employer_requests').select('id',{count:'exact',head:true}).eq('status','requested')),
  countRows(db.from('talent_employer_requests').select('id',{count:'exact',head:true}).in('status',['approved','in_progress','shortlist_ready'])),
  countRows(db.from('talent_employer_service_agreements').select('id',{count:'exact',head:true}).eq('status','proposed')),
  countRows(db.from('talent_employer_service_agreements').select('id',{count:'exact',head:true}).eq('status','accepted')),
  countRows(db.from('talent_employer_fee_milestones').select('id',{count:'exact',head:true}).eq('status','approved')),
  countRows(db.from('talent_employer_service_invoices').select('id',{count:'exact',head:true}).eq('mode','live').in('state',['open','payment_failed','disputed'])),
  countRows(db.from('talent_employer_service_invoices').select('id',{count:'exact',head:true}).eq('mode','live').eq('state','paid')),
  countRows(db.from('talent_finance_subscriptions').select('organization_id',{count:'exact',head:true}).in('status',['active','trialing'])),
  countRows(db.from('talent_finance_subscriptions').select('organization_id',{count:'exact',head:true}).in('status',['past_due','unpaid'])),
  countRows(db.from('notification_outbox').select('id',{count:'exact',head:true}).in('state',['queued','sending','delayed'])),
  countRows(db.from('notification_outbox').select('id',{count:'exact',head:true}).in('state',['bounced','complained','failed','dead'])),
  countRows(db.from('notification_outbox').select('id',{count:'exact',head:true}).eq('state','delivered')),
  countRows(db.from('organization_contracts').select('organization_id',{count:'exact',head:true}).eq('active',true)),
 ]);
 const liveStripe=Boolean(process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')||
   process.env.STRIPE_SECRET_KEY?.startsWith('rk_live_'));
 const subscriptionWebhook=Boolean(process.env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_'));
 const employerWebhook=Boolean(process.env.TALENT_EMPLOYER_SERVICE_WEBHOOK_LIVE_SECRET?.startsWith('whsec_'));
 const resend=Boolean(process.env.RESEND_API_KEY?.startsWith('re_')&&process.env.RESEND_WEBHOOK_SECRET?.startsWith('whsec_'));
 const paymentReady=liveStripe&&subscriptionWebhook&&employerWebhook;
 const billingMetrics:Metric[]=[
  {label:'Suscripciones Talent activas',count:subscriptionsActive,description:'Planes educativos y Talent se registran por separado. Esta cifra solo cuenta Talent.',href:'/talent/planes',link:'Gestión de planes'},
  {label:'Suscripciones con pago pendiente',count:subscriptionsDue,description:'Requieren seguimiento de cobro; no son ingresos confirmados.',href:'/admin/direccion/finanzas',link:'Revisar finanzas',critical:subscriptionsDue!==null&&subscriptionsDue>0},
  {label:'Facturas LIVE de servicio por cobrar',count:liveInvoicesOpen,description:'Incluye abiertas, pagos fallidos y disputas. Sin contar borradores como deuda.',href:'/admin/crm/talent/operaciones',link:'Mesa de facturación',critical:liveInvoicesOpen!==null&&liveInvoicesOpen>0},
  {label:'Facturas LIVE pagadas',count:liveInvoicesPaid,description:'Estado conciliado por Stripe, sin sustituir la verificación de liquidación bancaria.',href:'/admin/direccion/finanzas',link:'Libro de Finanzas'},
 ];
 const openCases=[newRequests,activeTalent,agreementsPending,milestonesApproved,liveInvoicesOpen,emailIssues,subscriptionsDue]
  .filter((x):x is number=>x!==null).reduce((a,b)=>a+b,0);
 return <main className="wrap crm-x crm-owner-ui harkat-circuit crm-core">
  <header className="harkat-hero">
   <div className="gx-heading"><p className="gx-eyebrow">PRIVADO · SOLO PROPIETARIO</p><h1>Circuito comercial</h1>
    <p className="crm-sub">La operación de Harkat en una sola vista: solicitudes, contratos, Stripe, Talent y correos. Cifras tomadas de registros de producción.</p></div>
   <Link prefetch={false} className="harkat-back" href="/admin/crm">Volver a Harkat <ArrowUpRight size={17} aria-hidden="true"/></Link>
  </header>
  <div className="harkat-overview" role="status"><ShieldCheck size={24} aria-hidden="true"/><p><strong>Centro de lectura y seguimiento.</strong> {openCases} registros en etapas que requieren atención, según las fuentes disponibles. No emite cobros, facturas, correos ni firma acuerdos.</p></div>
  <nav className="circuit-jumps" aria-label="Etapas del circuito"><a href="#captacion">Captación</a><a href="#talent">Talent</a><a href="#contratos">Contratos</a><a href="#cobros">Cobros</a><a href="#correos">Correos</a></nav>
  <Section id="captacion" title="1. Captación y Harkat" description="Convertir prospectos en oportunidades trazables, sin confundir la proyección comercial con pagos." icon={BriefcaseBusiness}>
   <MetricCard metric={{label:'Prospectos por contactar',count:prospects,description:'Etapas prospecto y contactado.',href:'/admin/crm?view=cuentas&segment=prospectos',link:'Ver prospectos'}}/>
   <MetricCard metric={{label:'Oportunidades en negociación',count:activeDeals,description:'Etapas demostración y propuesta.',href:'/admin/crm?view=pipeline',link:'Abrir pipeline'}}/>
  </Section>
  <Section id="talent" title="2. Talent · Headhunting" description="Las empresas solicitan posiciones y tú gestionas personalmente búsqueda, entrevistas y presentación privada." icon={Building2}>
   <MetricCard metric={{label:'Solicitudes nuevas',count:newRequests,description:'Solicitudes empresariales pendientes de atención.',href:'/admin/crm/talent',link:'Revisar solicitudes',critical:newRequests!==null&&newRequests>0}}/>
   <MetricCard metric={{label:'Servicios en ejecución',count:activeTalent,description:'Expedientes aprobados, en curso o con terna preparada.',href:'/admin/crm/talent/operaciones',link:'Abrir operaciones'}}/>
  </Section>
  <Section id="contratos" title="3. Contratos y condiciones" description="Se distingue la aprobación del modelo por parte del propietario de la aceptación de cada acuerdo por la empresa." icon={FileSignature}>
   <MetricCard metric={{label:'Acuerdos por aceptar',count:agreementsPending,description:'Versiones propuestas; no equivalen a contratos firmados.',href:'/admin/crm/talent/operaciones',link:'Revisar acuerdos',critical:agreementsPending!==null&&agreementsPending>0}}/>
   <MetricCard metric={{label:'Acuerdos aceptados',count:agreementsAccepted,description:'Aceptaciones registradas con versión y huella de términos.',href:'/admin/crm/talent/operaciones',link:'Ver expedientes'}}/>
   <MetricCard metric={{label:'Hitos aprobados por facturar',count:milestonesApproved,description:'Hitos autorizados; la factura aún puede no existir.',href:'/admin/crm/talent/operaciones',link:'Gestionar hitos',critical:milestonesApproved!==null&&milestonesApproved>0}}/>
   <MetricCard metric={{label:'Contratos de plataforma activos',count:contractsActive,description:'Contratos educativos y de empresa; no confundir con acuerdos Talent.',href:'/admin/crm?view=servicios',link:'Ver servicios'}}/>
  </Section>
  <Section id="cobros" title="4. Stripe · Cobro y conciliación" description="Las suscripciones y las facturas por headhunting son circuitos distintos. Nunca contar cotizaciones como cobros." icon={Wallet}>
   {billingMetrics.map(metric=><MetricCard key={metric.label} metric={metric}/>)}
  </Section>
  <Section id="correos" title="5. Correos · Entrega y seguimiento" description="Resend gestiona el envío transaccional; los buzones de recepción se administran por separado." icon={Mail}>
   <MetricCard metric={{label:'Correos pendientes o demorados',count:emailPending,description:'Incluye cola, envío y demoras registradas.',href:'/admin/operations',link:'Revisar operación'}}/>
   <MetricCard metric={{label:'Rebotes y fallos registrados',count:emailIssues,description:'Revisar antes de reintentar; no duplicar mensajes de forma automática.',href:'/admin/operations',link:'Ver incidencias',critical:emailIssues!==null&&emailIssues>0}}/>
   <MetricCard metric={{label:'Correos entregados registrados',count:emailDelivered,description:'Entregas confirmadas por el proveedor y asentadas en el sistema.',href:'/admin/operations',link:'Supervisar entregas'}}/>
  </Section>
  <section className="crm-card harkat-section harkat-integrations" aria-label="Preparación operativa">
   <div className="harkat-section-header"><span className="harkat-section-icon"><ClipboardCheck size={22} aria-hidden="true"/></span><div><h2>Preparación de integraciones</h2><p>Diagnóstico de variables de configuración en este despliegue; no implica una operación financiera probada extremo a extremo.</p></div></div>
   <dl>
    <div><dt>Stripe LIVE + dos webhooks firmados</dt><dd>{paymentReady?'Configuración disponible':'Revisar configuración'}</dd></div>
    <div><dt>Correo transaccional + verificación de eventos</dt><dd>{resend?'Configuración disponible':'Revisar configuración'}</dd></div>
    <div><dt>Timbrado CFDI 4.0 (PAC)</dt><dd>Pendiente: independiente de Stripe Tax</dd></div>
   </dl>
   <p className="harkat-note"><ReceiptText size={17} aria-hidden="true"/> Los importes y el IVA deben proceder de la conciliación real. Un acuerdo aceptado no es por sí mismo una firma electrónica certificada ni un CFDI timbrado.</p>
  </section>
 </main>;
}

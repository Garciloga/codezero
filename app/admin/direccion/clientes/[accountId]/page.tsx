import Link from 'next/link';
import {Activity,ArrowLeft,BookOpen,ClipboardCheck,ContactRound,HeartHandshake,UsersRound,CalendarCheck} from 'lucide-react';
import '../../../crm/crm-premium.css';
import '../../../crm/crm-owner-premium.css';
import '../../../crm/crm-pro.css';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../components/localization/server';
import {getServerUser} from '../../../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../../../lib/admin';
import {supportSession} from '../../../../../lib/support-session';
import {operationsEnabled} from '../../../../../lib/operations-feature';
import {CRM_STAGE_LABELS,CRM_SOURCE_LABELS,CRM_LOST_LABELS,formatMxn,crmCanMove,CRM_STAGES} from '../../../../../lib/crm';
import {evaluateCustomerAdoption,type CustomerUsageSnapshot} from '../../../../../lib/crm-customer-adoption';
import {ALERT_LABELS,type AlertKind} from '../../../../../lib/retention-alerts';
import {evaluateCustomerSupport,type CustomerSupportSnapshot} from '../../../../../lib/crm-customer-support';
import {CUSTOMER_COPY} from '../../../../../lib/service360/customer-copy';
import {COPY as SERVICE_COPY} from '../../../../../lib/service360/copy';
import {harkatSupportCounts,type HarkatSupportCounts} from '../../../../../lib/service360/customers';
import {localeContext} from '../../../../../lib/localization/server';
import {customerSuccessPriorities} from '../../../../../lib/crm-customer-success-priorities';
import {customerHealthSummary} from '../../../../../lib/crm-customer-health';
import {evaluateCustomerPulse,type CustomerPulseSnapshot} from '../../../../../lib/crm-customer-pulse';
import {customerCommercialSummary,type CustomerCommercialSummary,type CustomerContract,type CustomerModuleEntitlement,type CustomerModuleSubscription,type CustomerLiveReceipt} from '../../../../../lib/crm-customer-commercial';
import { Button, Checkbox, DatePicker, Select, TextArea, TextField } from "../../../../ui";

export const dynamic='force-dynamic';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTACT_ROLES={primary:'Contacto principal',champion:'Champion',decision_maker:'Decision maker',billing:'Pagos',technical:'Contacto técnico',administrator:'Administrador'} as const;
const date=(s:string|null)=>s?new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',year:'numeric',month:'short',day:'numeric'}).format(new Date(s)):'Sin fecha';
type Activity={id:string;kind:string;body:string|null;metadata:Record<string,unknown>|null;created_at:string};
type CustomerPaymentReconciliation={
 status:'no_live_receipt'|'missing_finance_snapshot'|'finance_needs_review'|'charge_allocation_needs_review'|'refund_allocation_needs_review'|'linked_refund_observed'|'finance_matched_refund_unchecked'|'finance_matched_no_refund_observed';
 invoice_id:string|null;receipt_amount_paid_cents:number|null;receipt_currency:string|null;
 receipt_recorded_at:string|null;entitlements_granted:boolean|null;
 finance_snapshot_exists:boolean;finance_paid_cents:number|null;finance_status:string|null;
 charge_link_count:number;allocated_charge_cents:number;observed_refund_count:number;
 observed_charge_refund_cents:number;refund_exceeds_allocation:boolean;is_partial:boolean;
};
type Account={
 id:string;name:string;stage:keyof typeof CRM_STAGE_LABELS;source:keyof typeof CRM_SOURCE_LABELS;
 organization_id:string|null;expected_seats:number|null;expected_mxn_cents:number|null;
 next_step:string|null;next_step_at:string|null;lost_reason:string|null;
 created_at:string;updated_at:string;closed_at:string|null;
};

export default async function Cliente360({params,searchParams}:{params:Promise<{accountId:string}>;searchParams:Promise<{result?:string}>}){
 const {accountId}=await params;
 const {result}=await searchParams;
 if(!uuid.test(accountId)||!operationsEnabled())notFound();
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 if(await supportSession())notFound();
 let role='';
 try{role=(await requireAdmin(user.id)).role;}catch{notFound();}
 if(role!=='owner')notFound();
 const admin=createAdminSupabase();
 const [accountResult,contactsResult,activitiesResult,alertsResult,tasksResult,draftsResult]=await Promise.all([
  admin.from('crm_accounts').select('id,name,stage,source,organization_id,expected_seats,expected_mxn_cents,next_step,next_step_at,lost_reason,created_at,updated_at,closed_at').eq('id',accountId).maybeSingle(),
  admin.from('crm_contacts').select('id,full_name,email,phone,job_title,relationship_roles').eq('account_id',accountId).order('created_at').limit(101),
  admin.from('crm_activities').select('id,kind,body,metadata,created_at').eq('account_id',accountId).order('created_at',{ascending:false}).limit(101),
  admin.from('retention_alerts').select('id,kind,severity,created_at,detail').eq('crm_account_id',accountId).is('resolved_at',null).order('created_at',{ascending:false}).limit(21),
  admin.from('crm_customer_tasks').select('id,title,due_on,status,milestone_key,created_at,completed_at').eq('account_id',accountId).order('created_at',{ascending:false}).limit(101),
  admin.from('crm_customer_success_drafts').select('id,signal_key,priority,title,reason,status,month_bucket,created_at,archived_at,created_source').eq('account_id',accountId).order('created_at',{ascending:false}).limit(51),
 ]);
 if(accountResult.error||contactsResult.error||activitiesResult.error||alertsResult.error||tasksResult.error||draftsResult.error)throw Error('CRM_360_DATA_UNAVAILABLE');
 if(!accountResult.data)notFound();
 const a=accountResult.data as Account;
 const contacts=(contactsResult.data??[]).slice(0,100);
 const activities=(activitiesResult.data??[]).slice(0,100) as Activity[];
 let alerts=(alertsResult.data??[]).slice(0,20);
 const tasks=(tasksResult.data??[]).slice(0,100);
 const drafts=(draftsResult.data??[]).slice(0,50);
 const monthParts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',month:'2-digit',year:'numeric'}).formatToParts(new Date());
 const currentMonth=(monthParts.find(p=>p.type==='year')?.value??'')+'-'+(monthParts.find(p=>p.type==='month')?.value??'');
 const capturedThisMonth=new Set(drafts.filter(d=>d.month_bucket.slice(0,7)===currentMonth).map(d=>d.signal_key));
 const openTasks=tasks.filter(t=>t.status==='open');
 const milestones=['onboarding_7','onboarding_30','onboarding_60','onboarding_90'] as const;
 const milestoneDays=[7,30,60,90] as const;
 const onboardingTasks=new Map(tasks.filter(t=>t.milestone_key).map(t=>[t.milestone_key,t]));
 const onboardingCompleted=milestones.filter(key=>onboardingTasks.get(key)?.status==='done').length;
 const onboardingEstablished=milestones.filter(key=>onboardingTasks.has(key)).length;
 let partial=(contactsResult.data?.length??0)>100||(activitiesResult.data?.length??0)>100||(alertsResult.data?.length??0)>20||(tasksResult.data?.length??0)>100||(draftsResult.data?.length??0)>50;
 let organization:{id:string;name:string;active:boolean}|null=null;
 let contract:CustomerContract|null=null;
 let commercial:CustomerCommercialSummary|null=null;
 let assignedSeats:number|null=null,enabledMembers:number|null=null;
 let usage:CustomerUsageSnapshot|null=null,usageUnavailable=false;
 let support:CustomerSupportSnapshot|null=null,supportUnavailable=false;
 let service360:HarkatSupportCounts|null=null;
 let pulse:CustomerPulseSnapshot|null=null,pulseUnavailable=false;
 let paymentEvidence:CustomerPaymentReconciliation|null=null,paymentUnavailable=false;
 if(a.organization_id){
  const [o,c,seats,enabled,usageResult,entitlementsResult,subscriptionsResult,receiptsResult,organizationAlerts,supportResult,pulseResult,paymentResult,serviceResult]=await Promise.all([
   admin.from('organizations').select('id,name,active').eq('id',a.organization_id).maybeSingle(),
   admin.from('organization_contracts').select('plan_name,seat_limit,active,valid_until').eq('organization_id',a.organization_id).maybeSingle(),
   admin.from('organization_memberships').select('*',{head:true,count:'exact'}).eq('organization_id',a.organization_id),
   admin.from('organization_memberships').select('*',{head:true,count:'exact'}).eq('organization_id',a.organization_id).eq('active',true),
   admin.rpc('crm_customer_usage_snapshot',{p_account:accountId}),
   admin.from('organization_module_entitlements').select('entitlement_key,active,seat_limit,valid_until,sources').eq('organization_id',a.organization_id).order('entitlement_key').limit(101),
   admin.from('organization_module_subscriptions').select('module_key,status,quantity,current_period_end,cancel_at_period_end,livemode').eq('organization_id',a.organization_id).order('module_key').limit(101),
   admin.from('enterprise_live_payment_receipts').select('stripe_invoice_id,amount_paid_cents,currency,received_at,livemode,entitlements_granted,paid_period_end').eq('organization_id',a.organization_id).eq('livemode',true).order('received_at',{ascending:false}).limit(26),
   admin.from('retention_alerts').select('id,kind,severity,created_at,detail').eq('organization_id',a.organization_id).is('resolved_at',null).order('created_at',{ascending:false}).limit(21),
   admin.rpc('crm_customer_support_summary',{p_account:accountId}),
   admin.rpc('crm_customer_pulse_summary',{p_account:accountId}),
   admin.rpc('crm_customer_payment_reconciliation',{p_account:accountId}),
   a.stage==='won'?admin.rpc('service360_harkat_summary',{p_account:accountId,p_actor:user.id}):null,
  ]);
  if(o.error||c.error)throw Error('CRM_ORGANIZATION_UNAVAILABLE');
  if(entitlementsResult.error||subscriptionsResult.error||receiptsResult.error)throw Error('CRM_COMMERCIAL_EVIDENCE_UNAVAILABLE');
  if(organizationAlerts.error)throw Error('CRM_RETENTION_ALERTS_UNAVAILABLE');
  if((organizationAlerts.data?.length??0)>20)partial=true;
  const combined=new Map([...alerts,...(organizationAlerts.data??[]).slice(0,20)].map(item=>[item.id,item]));
  const merged=[...combined.values()].sort((x,y)=>Date.parse(y.created_at)-Date.parse(x.created_at));
  if(merged.length>20)partial=true;
  alerts=merged.slice(0,20);
  if(!seats.error)assignedSeats=seats.count;
  if(!enabled.error)enabledMembers=enabled.count;
  if(usageResult.error)usageUnavailable=true;
  else usage=(usageResult.data??null) as CustomerUsageSnapshot|null;
  if(supportResult.error)supportUnavailable=true;
  else support=(supportResult.data??null) as CustomerSupportSnapshot|null;
  if(serviceResult&&!serviceResult.error)service360=harkatSupportCounts(serviceResult.data);
  if(pulseResult.error)pulseUnavailable=true;
  else pulse=(pulseResult.data??null) as CustomerPulseSnapshot|null;
  if(paymentResult.error)paymentUnavailable=true;
  else paymentEvidence=(paymentResult.data??null) as CustomerPaymentReconciliation|null;
  organization=o.data;contract=c.data;
  commercial=customerCommercialSummary({
   contract:c.data as CustomerContract|null,
   assignedSeats:seats.error?null:seats.count,
   enabledMembers:enabled.error?null:enabled.count,
   entitlements:(entitlementsResult.data??[]).slice(0,100) as CustomerModuleEntitlement[],
   subscriptions:(subscriptionsResult.data??[]).slice(0,100) as CustomerModuleSubscription[],
   receipts:(receiptsResult.data??[]).slice(0,25) as CustomerLiveReceipt[],
  });
 }
 const serviceLocale=service360?(await localeContext()).locale:'es';
 const serviceCopy=CUSTOMER_COPY[serviceLocale];
 const adoption=evaluateCustomerAdoption(usage);
 const supportHealth=evaluateCustomerSupport(support);
 const pulseHealth=evaluateCustomerPulse(pulse);
 const health=customerHealthSummary({adoption,support:supportHealth,commercial,pulse:pulseHealth});
 const healthLabel=health.status==='insufficient'?'Sin datos suficientes':health.status==='green'?'Verde':health.status==='yellow'?'Amarillo':'Rojo';
 const supportLabel=supportHealth.status==='green'?'Verde':supportHealth.status==='yellow'?'Amarillo':supportHealth.status==='red'?'Rojo':'Gris';
 const priorities=customerSuccessPriorities({
  adoption,support:supportHealth,commercial,pulse:pulseHealth,
  onboarding:{established:onboardingEstablished,completed:onboardingCompleted,partial},
 });
 const adoptionLabel=adoption.status==='green'?'Verde':adoption.status==='yellow'?'Amarillo':adoption.status==='red'?'Rojo':'Gris';
 const done=a.stage==='won'||a.stage==='lost';
 const money=formatMxn(a.expected_mxn_cents);
 const crmHref='/admin/crm#account-'+accountId;
 const transitions=CRM_STAGES.filter(stage=>crmCanMove(a.stage,stage));
 const linkedOptions=a.stage==='proposal'?await admin.from('organizations').select('id,name').order('name').limit(101):null;
 const companies=linkedOptions&&!linkedOptions.error?(linkedOptions.data??[]).slice(0,100):[];
 const companiesPartial=(linkedOptions?.data?.length??0)>100;
 return <LocalizedContent><main className="wrap crm-x crm-owner-ui">
  <header className="crm-head crm-head-pro">
   <div className="gx-heading"><p className="gx-eyebrow">Harkat · Customer 360° · Privado</p><h1 translate="no">{a.name}</h1>
    <p className="crm-sub">{CRM_STAGE_LABELS[a.stage]} · Origen: {CRM_SOURCE_LABELS[a.source]??'Otro'} · Creado: {date(a.created_at)}. Seguimiento de la cuenta, personas clave y adopción real, con trazabilidad comercial.</p>
   </div>
   <div className="crm-head-actions">
    <Link className="btn secondary" href="/admin/crm?view=cuentas"><ArrowLeft size={16} aria-hidden="true"/> Volver a Harkat</Link>
    <Link className="btn secondary" href="/admin/direccion">Dirección</Link>
   </div>
  </header>
  <nav className="crm-tabs" aria-label="Áreas de Customer 360°">
    <a href="#resumen" aria-current="page">Resumen</a>
    <a href="#salud">Salud integral</a>
    <a href="#comercial">Contrato y cobros</a>
    <a href="#adopcion">Adopción</a>
    <a href="#onboarding">Onboarding</a>
    <a href="#soporte">Soporte</a>
    <a href="#satisfaccion">Satisfacción</a>
    <a href="#prioridades">Prioridades</a>
    <a href="#nara-borradores">Bandeja Nara</a>
    <a href="#contactos">Contactos</a>
    <a href="#seguimientos">Seguimientos</a>
    <a href="#historial">Historial</a>
  </nav>
  {result&&<p className={'crm-flash '+(result==='saved'?'ok':'bad')} role={result==='saved'?'status':'alert'}>{result==='saved'?'Cambio registrado y auditado.':'El cambio no pudo guardarse. Revisa la etapa y vuelve a intentarlo.'}</p>}
  {partial&&<p className="crm-flash bad" role="alert">La ficha contiene más historial del permitido en una sola consulta. Mostrando los registros más recientes, no la totalidad.</p>}
  <section className="crm-kpis crm-kpis-main" id="resumen" aria-label="Resumen de cuenta">
   <article className="crm-kpi"><span>{a.stage==='won'?'Plan vinculado':'Valor comercial esperado'}</span><b>{a.stage==='won'?(contract?.plan_name??'Sin contrato'):money}</b><small>{a.stage==='won'?'Contrato interno; pago pendiente de conciliación':'Estimación en MXN, no ingreso'}</small></article>
   <article className="crm-kpi"><span>{a.stage==='won'?'Seats contratados':'Asientos potenciales'}</span><b>{a.stage==='won'?(contract?.seat_limit??'—'):(a.expected_seats??'—')}</b><small>{a.stage==='won'?'Según contrato vigente consultable':'Aún no facturados'}</small></article>
   <article className="crm-kpi"><span>{a.stage==='won'?'Membresías habilitadas':'Etapa actual'}</span><b>{a.stage==='won'?(enabledMembers??'—'):CRM_STAGE_LABELS[a.stage]}</b><small>{a.stage==='won'?'No equivale a uso en 30 días':'Negocio abierto'}</small></article>
   <article className="crm-kpi"><span>Alertas de retención</span><b>{alerts.length}</b><small>Abiertas y vinculadas a esta cuenta</small></article>
  </section>
  {a.stage==='won'&&<section className="crm-card" id="salud" aria-label="Salud integral parcial del cliente">
   <div className="crm-section-title"><Activity size={20} aria-hidden="true"/><h2>Salud integral del cliente · evidencia parcial</h2></div>
   <div className="crm-kpis crm-kpis-main">
    <article className="crm-kpi"><span>Índice orientativo</span><b>{health.score===null?'Sin datos':health.score+'/100'}</b><small>{healthLabel} · no es riesgo predictivo de cancelación</small></article>
    <article className="crm-kpi"><span>Fuentes disponibles</span><b>{health.availableDomains}/{health.totalDomains}</b><small>Solo combina fuentes verificables</small></article>
    <article className="crm-kpi"><span>Adopción</span><b>{health.domains[0].score===null?'Sin datos':health.domains[0].score+'/100'}</b><small>Instrumentación parcial de producto</small></article>
    <article className="crm-kpi"><span>Soporte</span><b>{health.domains[1].score===null?'Sin datos':health.domains[1].score+'/100'}</b><small>Solo tickets vinculados</small></article>
   </div>
   <p role="status"><span className={'crm-dot '+(health.status==='red'?'critical':health.status==='yellow'?'warning':'info')} aria-hidden="true"/>
    <strong>Indicador: {healthLabel}</strong> · {health.availableDomains<2?'Se requieren al menos dos dimensiones con datos válidos antes de emitir una puntuación.':'Promedio ponderado de las dimensiones disponibles, con alertas críticas visibles.'}
   </p>
   <ul className="crm-list">{health.domains.map(d=><li key={d.key}><b>{d.label}</b> · {d.score===null?'Sin información suficiente':d.score+'/100'} · <span className="crm-muted">{d.evidence}</span></li>)}</ul>
   {health.reasons.length>0&&<div role="alert"><b>Señales para revisar</b><ul>{health.reasons.map((reason,i)=><li key={i}>{reason}</li>)}</ul></div>}
   <p className="crm-muted">Índice descriptivo, no una probabilidad de abandono ni un diagnóstico de satisfacción. Las fuentes ausentes no cuentan como cero. Los contratos internos no prueban pagos; la encuesta solo representa a quienes respondieron. No se generan cobros, mensajes ni decisiones automáticas.</p>
  </section>}
  <section className="crm-cols" id="seguimientos">
   <article className="crm-card">
    <div className="crm-section-title"><ClipboardCheck size={20} aria-hidden="true"/><h2>Siguiente movimiento</h2></div>
    <p><b>{a.next_step||'Aún no hay una acción definida'}</b></p>
    <p>Fecha programada: <time>{date(a.next_step_at)}</time></p>
    {a.next_step_at&&!done&&new Date(a.next_step_at).getTime()<Date.now()&&<p role="alert">Seguimiento vencido.</p>}
    {a.lost_reason&&<p>Motivo de pérdida: {CRM_LOST_LABELS[a.lost_reason as keyof typeof CRM_LOST_LABELS]??'Otro'}</p>}
    {a.stage!=='lost'&&<details><summary>{a.stage==='won'?'Registrar nota de Customer Success':'Registrar nota o próxima acción'}</summary>
      <form action="/api/admin/direccion/crm" method="post" className="crm-form">
       <input type="hidden" name="account_id" value={a.id}/><input type="hidden" name="action" value="note"/>
       <TextArea label="Nota de actividad (opcional)" name="body" maxLength={2000} rows={3} />
       {a.stage!=='won'&&<><TextField label="Próximo paso" name="next_step" maxLength={300} placeholder="Ej. confirmar demostración" />
       <DatePicker label="Fecha para seguimiento" name="next_step_at" /></>}
       <Button type="submit">Guardar seguimiento</Button>
      </form>
     </details>}
    {!!transitions.length&&<details><summary>Cambiar etapa comercial</summary>
      <p className="crm-muted">Las transiciones se registran con historial. Una venta marcada como ganada no puede reabrirse.</p>
      <form method="post" action="/api/admin/direccion/crm" className="crm-form">
       <input type="hidden" name="account_id" value={a.id}/><input type="hidden" name="action" value="move"/>
       <Select label="Etapa destino" name="stage" options={[...transitions.map((x) => ({ id: String(x), label: String(CRM_STAGE_LABELS[x]) }))]} />
       <Select label="Motivo de pérdida (solo al seleccionar Perdido)" name="lost_reason" options={[{ id: String(""), label: "Seleccionar cuando aplique" }, ...Object.entries(CRM_LOST_LABELS).map(([key,label]) => ({ id: String(key), label: label }))]} />
       {a.stage==='proposal'&&<Select label="Organización asociada (al marcar Ganada)" name="organization_id" defaultValue={a.organization_id??''} options={[{ id: "", label: "Sin vínculo comercial verificado" }, ...companies.map((c) => ({ id: String(c.id), label: String(c.name) }))]} />}
       {companiesPartial&&<p role="alert">Lista limitada a 100 organizaciones. Valida el vínculo antes de cerrarla.</p>}
       <TextArea label="Justificación opcional" name="note" maxLength={2000} rows={2} />
       <Button variant="secondary" type="submit">Registrar cambio de etapa</Button>
      </form>
     </details>}
    <p className="crm-muted">Estas acciones usan el historial y las reglas transaccionales existentes. No crean cargos, planes ni suscripciones.</p>
   </article>
   <article className="crm-card">
    <div className="crm-section-title"><HeartHandshake size={20} aria-hidden="true"/><h2>Relación empresarial</h2></div>
    {!organization?<p>Sin organización cliente vinculada. No se infiere ninguna suscripción ni cobro de este prospecto.</p>:<>
      <p><b translate="no">{organization.name}</b> · {organization.active?'Activa':'Inactiva'}</p>
      {contract?<p>Contrato: {contract.plan_name} · {contract.seat_limit} asientos · {contract.active?'Activo':'Inactivo'} · Vigencia: {date(contract.valid_until)}</p>:<p className="gds-empty-inline">Sin contrato consultable.</p>}
      <p className="crm-muted">Este contrato interno no confirma una factura o suscripción cobrada en Stripe. La conciliación requiere evidencia del pago y un identificador verificado.</p>
      <Link href="/internal/finance/stripe">Ver conciliación Stripe</Link>
      <Link className="btn secondary" href={'/admin/clients/'+organization.id}>Ver núcleo del cliente</Link>
    </>}
   </article>
  </section>
  {a.stage==='won'&&<section className="crm-card" id="comercial" aria-label="Estado comercial y evidencia de Stripe">
   <div className="crm-section-title"><HeartHandshake size={20} aria-hidden="true"/><h2>Contrato, licencias y comprobantes</h2></div>
   {!organization?<p>Sin organización vinculada. No es posible verificar módulos, licencias o pagos.</p>:<>
    <div className="crm-kpis crm-kpis-main">
     <article className="crm-kpi"><span>Contrato registrado</span><b>{contract?.plan_name??'Sin contrato'}</b>
      <small>{commercial?.contractHealth==='active'?'Vigente según contrato interno':
       commercial?.contractHealth==='due_soon'?'Revisión de vencimiento próxima':
       commercial?.contractHealth==='expired'?'Fecha contractual vencida':
       commercial?.contractHealth==='inactive'?'Registrado como inactivo':'Vigencia sin confirmar'}</small></article>
     <article className="crm-kpi"><span>Seats contratados</span><b>{commercial?.contractedSeats??'—'}</b><small>Registro del contrato, no cobro verificado</small></article>
     <article className="crm-kpi"><span>Membresías asignadas</span><b>{commercial?.assignedSeats??'—'}</b><small>{commercial?.overallocatedSeats?'Excedente: '+commercial.overallocatedSeats:'Disponibles: '+(commercial?.availableSeats??'—')}</small></article>
     <article className="crm-kpi"><span>Miembros habilitados</span><b>{commercial?.enabledMembers??'—'}</b><small>No equivale a personas activas en la plataforma</small></article>
    </div>
    {contract?.valid_until&&<p className="crm-muted">Vencimiento del contrato: {date(contract.valid_until)}. {commercial?.contractHealth==='due_soon'?'Programar revisión antes de su fecha de fin.':commercial?.contractHealth==='expired'?'Revisar renovación o suspensión con evidencia.':''}</p>}
    <h3>Módulos y derechos registrados</h3>
    {commercial?.enabledModules.length?<ul className="crm-list">{commercial.enabledModules.map(m=><li key={m.entitlement_key}>
      <b>{m.entitlement_key.replace(/_/g,' ')}</b> · Seat límite {m.seat_limit??'No especificado'} · Vigencia {date(m.valid_until)}
     </li>)}</ul>:<p>No hay módulos empresariales habilitados consultables para esta organización.</p>}
    <h3>Suscripciones de módulos registradas en Live</h3>
    {commercial?.liveModuleSubscriptions.length?<ul className="crm-list">{commercial.liveModuleSubscriptions.map(m=><li key={m.module_key}>
      <b>{m.module_key.replace(/_/g,' ')}</b> · Estado del registro: {m.status} · Seats: {m.quantity} · Período hasta: {date(m.current_period_end)}
      {m.cancel_at_period_end?' · Cancelación programada al fin del período':''}
     </li>)}</ul>:<p>Sin suscripciones Live de módulos registradas; no significa que la empresa no tenga acceso gratuito o contractual.</p>}
    <h3>Evidencia de pago empresarial Stripe</h3>
    {commercial?.latestLivePaidReceipt?<p>
      Último comprobante de pago Live registrado: <strong>{(commercial.latestLivePaidReceipt.amount_paid_cents/100).toFixed(2)} {commercial.latestLivePaidReceipt.currency.toUpperCase()}</strong> · Evento recibido {date(commercial.latestLivePaidReceipt.received_at)}. Se consultaron {commercial.qualifyingLiveReceiptsShown} comprobantes válidos en la muestra reciente.
     </p>:<p><strong>Pago no acreditado en esta fuente.</strong> No se encontró un comprobante Live empresarial con importe positivo registrado. Revisar Stripe antes de afirmar que el cliente pagó.</p>}
    {commercial?.latestLivePaidReceipt&&<p className="crm-muted">Derechos derivados de este comprobante: {commercial.latestLivePaidReceipt.entitlements_granted?'Concesión registrada':'No se registra concesión de derechos'}. El pago y la habilitación son hechos diferentes.</p>}
    <h3>Conciliación financiera y reembolsos observados</h3>
    {paymentUnavailable?<p>La conciliación de Stripe no está disponible temporalmente; no se confirma estado de cobro.</p>:
     !paymentEvidence?<p>Sin cuenta ganada y vinculada para conciliar.</p>:
     <div>
      <p><b>Estado de evidencia:</b> {paymentEvidence.status==='no_live_receipt'?'Sin recibo empresarial Live registrado':
       paymentEvidence.status==='missing_finance_snapshot'?'Existe comprobante Live; falta su registro de conciliación financiera':
       paymentEvidence.status==='finance_needs_review'?'El comprobante y el registro financiero necesitan revisión de conciliación':
       paymentEvidence.status==='charge_allocation_needs_review'?'La suma de cargos vinculados no coincide con el importe pagado; requiere conciliación':
       paymentEvidence.status==='refund_allocation_needs_review'?'Reembolso(s) registrados superan el importe asociado al cargo; requiere revisión financiera':
       paymentEvidence.status==='linked_refund_observed'?'Se observó al menos un reembolso vinculado al cargo de esta factura':
       paymentEvidence.status==='finance_matched_refund_unchecked'?'Importe conciliado; sin enlace de cargos para comprobar reembolsos':
       'Importe conciliado; no se observaron reembolsos vinculados en las fuentes registradas'}</p>
      {paymentEvidence.invoice_id&&<p className="crm-muted">Factura Stripe: {paymentEvidence.invoice_id} · Importe Live registrado: {paymentEvidence.receipt_amount_paid_cents===null?'—':(paymentEvidence.receipt_amount_paid_cents/100).toFixed(2)} {paymentEvidence.receipt_currency?.toUpperCase()??''} · Estado financiero: {paymentEvidence.finance_status??'Sin conciliación'} · Cargo(s) vinculados: {paymentEvidence.charge_link_count??0} · Importe asociado a cargos: {(paymentEvidence.allocated_charge_cents/100).toFixed(2)} {paymentEvidence.receipt_currency?.toUpperCase()??''} · Reembolso(s) observados: {paymentEvidence.observed_refund_count??0}.</p>}
      {paymentEvidence.observed_refund_count>0&&<p className="crm-muted">Importe de reembolsos asociados a cargos: {(paymentEvidence.observed_charge_refund_cents/100).toFixed(2)} {paymentEvidence.receipt_currency?.toUpperCase()??''}. Se requiere revisión del estado actual de Stripe y su distribución financiera.</p>}
     </div>}
    <p className="crm-muted">Cada fuente se muestra por separado. Los derechos habilitados no prueban un cobro; el historial de recibos tampoco confirma automáticamente saldo actual, ausencia de reembolsos ni renovación futura. No se crean facturas ni cargos desde esta ficha.</p>
    <Link href="/internal/finance/stripe">Consultar conciliación de Stripe</Link>
   </>}
  </section>}
  {a.stage==='won'&&<section className="crm-card" id="adopcion" aria-label="Adopción de Customer 360">
   <div className="crm-section-title"><Activity size={20} aria-hidden="true"/><h2>Adopción de producto · últimos 7 y 30 días</h2></div>
   <div className="crm-kpis crm-kpis-main">
    <article className="crm-kpi"><b>{usage?.active_7d??'—'}</b><p className="crm-muted">Personas con acciones · 7 días</p></article>
    <article className="crm-kpi"><b>{usage?.active_30d??'—'}</b><p className="crm-muted">Personas con acciones · 30 días</p></article>
    <article className="crm-kpi"><b>{enabledMembers??'—'}</b><p className="crm-muted">Membresías habilitadas</p></article>
    <article className="crm-kpi"><b>{adoption.score==null?'Sin datos':adoption.score+'/100'}</b><p className="crm-muted">Índice de uso observado · {adoptionLabel}</p></article>
   </div>
   <p role="status"><span className={'crm-dot '+(adoption.status==='red'?'critical':adoption.status==='yellow'?'warning':'info')} aria-hidden="true"/><strong>Semáforo: {adoptionLabel}</strong> · {usageUnavailable?'Servicio de medición temporalmente no disponible.':adoption.reason}</p>
   {adoption.ratio7!=null&&<p>Adopción observable: <strong>{adoption.ratio7}% en 7 días</strong> · <strong>{adoption.ratio30}% en 30 días</strong> de miembros habilitados.</p>}
   {adoption.declining&&<p role="alert">La cantidad de personas activas esta semana cayó al menos 50% respecto de la semana anterior.</p>}
   {usage&&<p>Eventos observados en 30 días: Clock-in <b>{usage.clock_actions_30d}</b> · Time Off <b>{usage.time_off_actions_30d}</b> · Formación <b>{usage.training_actions_30d}</b> · Academia <b>{usage.academy_actions_30d}</b> · Decisiones de cursos <b>{usage.course_decision_actions_30d}</b> · Acuses de asistencia <b>{usage.attendance_ack_actions_30d}</b>.</p>}
   <p>{adoption.recommendation}</p>
   <p className="crm-muted">Indicador parcial y descriptivo: solo registra acciones verificadas en Clock-in, solicitudes de Time Off, formación, academia, decisiones de cursos enviadas y acuses de asistencia. No mide sesiones iniciadas, ni todos los módulos, ni la satisfacción. No confundimos membresías habilitadas con usuarios que utilizaron Garciloga. Cuando falta evidencia, el semáforo permanece gris. No confirma cobros ni renovaciones.</p>
   <p className="crm-muted">Seats contratados: {contract?.seat_limit??'—'} · Membresías registradas: {assignedSeats??'—'} · Disponibles estimados: {contract&&assignedSeats!=null?Math.max(0,contract.seat_limit-assignedSeats):'—'}.</p>
  </section>}
  {a.stage==='won'&&<section className="crm-card" id="soporte" aria-label="Salud de soporte de cliente">
   <div className="crm-section-title"><UsersRound size={20} aria-hidden="true"/><h2>Salud de soporte · Customer Success</h2></div>
   <p role="status"><span className={'crm-dot '+(supportHealth.status==='red'?'critical':supportHealth.status==='yellow'?'warning':'info')} aria-hidden="true"/>
    <strong>Semáforo de soporte: {supportLabel}</strong> · {supportUnavailable?'Resumen temporalmente no disponible.':supportHealth.reason}
   </p>
   <div className="crm-kpis crm-kpis-main">
    <article className="crm-kpi"><span>Tickets vinculados</span><b>{support?.total??'—'}</b><small>Asociación explícita y revisada</small></article>
    <article className="crm-kpi"><span>En seguimiento</span><b>{support?.open??'—'}</b><small>Abiertos, en proceso o esperando usuario</small></article>
    <article className="crm-kpi"><span>Alta prioridad pendientes</span><b>{support?support.urgent_open+support.high_open:'—'}</b><small>Urgentes y altos; sin leer contenido privado</small></article>
    <article className="crm-kpi"><span>Resueltos o cerrados</span><b>{support?.resolved??'—'}</b><small>Entre los tickets asociados a la cuenta</small></article>
   </div>
   {support&&support.total>0&&<p className="crm-muted">Reaperturas: {support.reopened} · Esperando respuesta inicial: {support.first_response_pending} · Esperando al usuario: {support.waiting_user}.</p>}
   {support?.recent.length?<ul className="crm-list">{support.recent.map(t=><li key={t.id}>
    <b>Ticket #{t.id}</b> · Estado {t.status} · Prioridad {t.priority} · Actualizado {date(t.updated_at)}
   </li>)}</ul>:<p>Sin tickets verificados asociados a esta empresa.</p>}
   {organization&&<details><summary>Vincular ticket verificado</summary>
     <form method="post" action="/api/admin/direccion/crm" className="crm-form">
      <input type="hidden" name="account_id" value={a.id}/>
      <input type="hidden" name="action" value="customer_support_link"/>
      <TextField label="ID numérico del ticket de Soporte" name="ticket_id" isRequired inputMode="numeric" />
      <Checkbox name="confirm_link" value="yes" isRequired>Confirmo que revisé el ticket y que pertenece a esta cuenta empresarial.</Checkbox>
      <Button variant="secondary" type="submit">Asociar ticket</Button>
     </form>
     <p className="crm-muted">Solo se permite asociar un ticket de un usuario con una única membresía empresarial activa en esta organización; no se admiten incidencias privadas ni asociaciones a dos cuentas diferentes. No se copian mensajes, adjuntos, nombres ni descripciones.</p>
    </details>}
   <p className="crm-muted">Semáforo parcial: refleja únicamente los tickets expresamente vinculados. No mide automáticamente todos los tickets, satisfacción CSAT, NPS ni la calidad de resolución. La ausencia de tickets vinculados deja el semáforo gris, no verde.</p>
  </section>}
  {service360&&<section className="crm-card" aria-label={serviceCopy.harkat}>
   <h2>{serviceCopy.harkat}</h2>
   <p>{serviceCopy.harkatPeriod}</p>
   <div className="crm-kpis crm-kpis-main">
    <article className="crm-kpi"><span>{serviceCopy.total}</span><b>{service360.total}</b></article>
    <article className="crm-kpi"><span>{SERVICE_COPY[serviceLocale].open}</span><b>{service360.open}</b></article>
    <article className="crm-kpi"><span>{SERVICE_COPY[serviceLocale].resolved}</span><b>{service360.resolved}</b></article>
   </div>
  </section>}
  {a.stage==='won'&&<section className="crm-card" id="satisfaccion" aria-label="Satisfacción real de clientes">
    <div className="crm-section-title"><HeartHandshake size={20} aria-hidden="true"/><h2>Satisfacción y recomendación · CSAT / NPS</h2></div>
    {!organization?<p>Vincula una organización ganada para habilitar mediciones reales.</p>:<>
     <div className="crm-kpis crm-kpis-main">
      <article className="crm-kpi"><span>Respuestas del trimestre</span><b>{pulseHealth.responses??'—'}</b><small>Miembros autenticados de la empresa</small></article>
      <article className="crm-kpi"><span>CSAT medio</span><b>{pulseHealth.csatAverage===null?'Sin muestra':pulseHealth.csatAverage.toFixed(2)+'/5'}</b><small>Calificación voluntaria de satisfacción</small></article>
      <article className="crm-kpi"><span>NPS</span><b>{pulseHealth.npsScore===null?'Sin muestra':pulseHealth.npsScore}</b><small>Recomendación agregada, escala de −100 a 100</small></article>
      <article className="crm-kpi"><span>Protección de muestra</span><b>{pulse?.minimum_responses??3} respuestas</b><small>Mínimo para mostrar CSAT y NPS</small></article>
     </div>
     <p role="status">{pulseUnavailable?'No se pudo consultar la satisfacción en este momento.':pulseHealth.reason}</p>
     <p>Encuesta voluntaria para miembros activos de esta organización: <Link href={'/customer-feedback/'+organization.id}>Abrir enlace de encuesta CSAT/NPS</Link></p>
     <p className="crm-muted">Puedes compartir el enlace manualmente. Requiere que cada persona inicie sesión en su propia empresa y acepte participar; no se envían mensajes desde aquí.</p>
     <p className="crm-muted">Solo hay una respuesta por persona y trimestre, que se puede retirar. Las puntuaciones no se muestran con menos de tres respuestas, no se revelan identidades y no se presume satisfacción con muestras insuficientes. La puntuación refleja exclusivamente a quienes respondieron.</p>
    </>}
   </section>}
  {a.stage==='won'&&<section className="crm-card" id="prioridades" aria-label="Prioridades de Customer Success">
    <div className="crm-section-title"><ClipboardCheck size={20} aria-hidden="true"/><h2>Prioridades sugeridas · Customer Success</h2></div>
    {priorities.length?<ol className="crm-list">{priorities.map(item=><li key={item.key}>
      <span className={'crm-dot '+(item.priority==='critical'?'critical':item.priority==='high'||item.priority==='medium'?'warning':'info')} aria-hidden="true"/>
      <b>{item.title}</b> · {item.priority==='critical'?'Urgente':item.priority==='high'?'Alta':item.priority==='medium'?'Media':'Informativa'}
      <p className="crm-muted">{item.reason}</p>
    </li>)}</ol>:<p>No hay prioridades adicionales sustentadas por las señales disponibles. Revisa los planes y tickets antes de concluir que la cuenta está sana.</p>}
    <p className="crm-muted">Estas son sugerencias deterministas basadas en contratos internos, actividad observada, tickets verificados y tareas. No representan satisfacción confirmada, predicción de cancelación ni autorización para contactar clientes. No crean tareas ni envían correos automáticamente.</p>
   </section>}
  {a.stage==='won'&&<section className="crm-card" id="nara-borradores" aria-label="Bandeja interna Nara Customer Success">
   <div className="crm-section-title"><ClipboardCheck size={20} aria-hidden="true"/><h2>Nara Customer Success · Bandeja interna</h2></div>
   <p className="crm-muted">Sugerencias basadas en datos comprobados. Guarda una prioridad para revisarla, o archívala cuando deje de ser útil. No se crea una tarea de cliente ni se envían mensajes, llamadas o cargos.</p>
   <p className="crm-muted">Monitor de Nara Customer Success: {process.env.GARCILOGA_NARA_CS_AUTOPILOT_ENABLED==='1'&&process.env.GARCILOGA_NARA_CS_INTERNAL_DRAFTS_ENABLED==='1'?'Habilitado para borradores internos':'Desactivado'}. Nunca envía mensajes a clientes.</p>
   <p><Link href="/admin/direccion/customer-success-monitor">Ver historial verificable del monitor de Nara</Link></p>
   {priorities.length>0&&<div>
    <h3>Guardar sugerencias verificadas</h3>
    <ul className="crm-list">{priorities.map(item=><li key={item.key}>
     <b>{item.title}</b> · Prioridad {item.priority==='critical'?'crítica':item.priority==='high'?'alta':item.priority==='medium'?'media':'informativa'}
     {capturedThisMonth.has(item.key)?<p className="crm-muted">Esta sugerencia ya se registró este mes; no se duplicará.</p>:
      <form method="post" action="/api/admin/direccion/crm" className="crm-form">
       <input type="hidden" name="account_id" value={a.id}/>
       <input type="hidden" name="action" value="customer_success_draft_capture"/>
       <input type="hidden" name="signal_key" value={item.key}/>
       <Button variant="secondary" type="submit">Guardar en bandeja de Nara</Button>
      </form>}
    </li>)}</ul>
   </div>}
   <h3>Revisión de borradores registrados</h3>
   {drafts.length===0?<p>Sin sugerencias guardadas todavía. Nara no ha realizado acciones de contacto.</p>:
    <ul className="crm-list">{drafts.map(d=><li key={d.id}>
     <b>{d.title}</b> · {d.status==='draft'?'Pendiente de revisión':'Archivada'} · {date(d.created_at)} · {d.created_source==='nara_autopilot'?'Origen: Nara Customer Success':'Origen: propietario'}
     <p className="crm-muted">{d.reason}</p>
     {d.status==='draft'&&<form method="post" action="/api/admin/direccion/crm" className="crm-form">
      <input type="hidden" name="account_id" value={a.id}/>
      <input type="hidden" name="action" value="customer_success_draft_archive"/>
      <input type="hidden" name="draft_id" value={d.id}/>
      <Button variant="secondary" type="submit">Archivar sugerencia</Button>
     </form>}
    </li>)}</ul>}
   <p className="crm-muted">Los registros quedan en una bandeja privada y auditable del propietario. Los formularios recalculan las señales del servidor antes de guardar y un mismo motivo no se duplica por cuenta y mes. Próxima fase: automatización supervisada, nunca habilitada silenciosamente.</p>
  </section>}
  <section className="crm-card" id="contactos">
   <div className="crm-section-title"><ContactRound size={20} aria-hidden="true"/><h2>Mapa de contactos y decisores</h2></div>
   {!contacts.length?<p>Sin contactos registrados.</p>:<div className="crm-cols">
    {contacts.map(c=><article className="crm-card" key={c.id}>
     <b translate="no">{c.full_name||'Contacto'}</b>
     {c.job_title&&<p className="crm-muted">{c.job_title}</p>}
     {c.email&&<p translate="no">{c.email}</p>}{c.phone&&<p translate="no">{c.phone}</p>}
     <p className="crm-muted">{(c.relationship_roles??[]).map((role:string)=>CONTACT_ROLES[role as keyof typeof CONTACT_ROLES]??role).join(' · ')||'Sin rol definido'}</p>
     {a.stage==='won'&&<details><summary>Editar responsabilidad</summary>
      <form method="post" action="/api/admin/direccion/crm" className="crm-form">
       <input type="hidden" name="account_id" value={a.id}/>
       <input type="hidden" name="contact_id" value={c.id}/>
       <input type="hidden" name="action" value="customer_contact"/>
       <TextField label="Nombre" name="full_name" maxLength={120} defaultValue={c.full_name??''} isRequired />
       <TextField label="Cargo" name="job_title" maxLength={120} defaultValue={c.job_title??''} />
       <input type="hidden" name="email" value={c.email??''}/>
       <input type="hidden" name="phone" value={c.phone??''}/>
       <p className="crm-muted">Correo y teléfono conservan la identidad canónica del CRM.</p>
       {Object.entries(CONTACT_ROLES).map(([role,label])=><Checkbox key={role} name="role" value={String(role)} defaultSelected={(c.relationship_roles??[]).includes(role)}>{label}</Checkbox>)}
       <Button variant="secondary" type="submit">Guardar responsabilidades</Button>
      </form>
     </details>}
    </article>)}
   </div>}
   {a.stage==='won'&&<details><summary>Agregar contacto del cliente</summary>
    <form method="post" action="/api/admin/direccion/crm" className="crm-form">
     <input type="hidden" name="account_id" value={a.id}/><input type="hidden" name="action" value="customer_contact"/>
     <TextField label="Nombre completo" name="full_name" maxLength={120} minLength={2} isRequired />
     <TextField label="Cargo" name="job_title" maxLength={120} />
     <TextField label="Correo electrónico" name="email" maxLength={200} isRequired type="email" />
     <TextField label="Teléfono" name="phone" maxLength={25} />
     <p>Responsabilidades</p>
     {Object.entries(CONTACT_ROLES).map(([role,label])=><Checkbox key={role} name="role" value={String(role)}>{label}</Checkbox>)}
     <Button type="submit">Agregar contacto</Button>
    </form>
   </details>}
  </section>
  {a.stage==='won'&&<section className="crm-card" id="onboarding">
   <div className="crm-section-title"><CalendarCheck size={20} aria-hidden="true"/><h2>Onboarding · 7, 30, 60 y 90 días</h2></div>
   <p className="crm-muted">Plan de Customer Success basado en el cierre real de la oportunidad, sin recordatorios externos ni cargos. Progreso: {onboardingCompleted}/{milestones.length} hitos completados.</p>
   {onboardingEstablished===0?<p>Esta cuenta todavía no tiene un plan de onboarding registrado.</p>:
    <ol className="crm-list">{milestones.map((key,index)=>{
     const task=onboardingTasks.get(key);
     return <li key={key}><b>Día {milestoneDays[index]}</b> · {task?.title??'Pendiente de configurar'} ·
       {task?.status==='done'?' Completado':task?' Por realizar':' No generado'}
       {task?.due_on&&<> · Fecha: {date(task.due_on+'T12:00:00Z')}</>}
     </li>;
    })}</ol>}
   {onboardingEstablished<4&&<form method="post" action="/api/admin/direccion/crm" className="crm-form">
    <input type="hidden" name="account_id" value={a.id}/>
    <input type="hidden" name="action" value="customer_onboarding_plan"/>
    <Button variant="secondary" type="submit" disabled={!a.closed_at}>{onboardingEstablished===0?'Crear plan de onboarding':'Completar hitos faltantes'}</Button>
    {!a.closed_at&&<p className="crm-muted">La venta necesita una fecha de cierre registrada para programar sus hitos.</p>}
   </form>}
   <p className="crm-muted">Los hitos también aparecen en el plan de acciones y pueden marcarse como completados desde allí. La creación es idempotente: no duplica tareas existentes.</p>
  </section>}
  {a.stage==='won'&&<section className="crm-card">
   <div className="crm-section-title"><ClipboardCheck size={20} aria-hidden="true"/><h2>Plan de acciones de Customer Success</h2></div>
   <p className="crm-muted">{openTasks.length} acciones pendientes. Las tareas se conservan al completar, con su autor y fecha.</p>
   {tasks.length?<ul className="crm-list">{tasks.map(task=><li key={task.id}>
    <b>{task.title}</b> · {task.status==='done'?'Completada':'Pendiente'} · {task.due_on?('Fecha: '+date(task.due_on+'T12:00:00Z')):'Sin fecha'}
    {task.status==='open'&&<form method="post" action="/api/admin/direccion/crm" className="crm-actions">
     <input type="hidden" name="account_id" value={a.id}/><input type="hidden" name="action" value="customer_task_complete"/>
     <input type="hidden" name="task_id" value={task.id}/><Button variant="secondary" type="submit">Completar</Button>
    </form>}
   </li>)}</ul>:<p>No hay acciones registradas todavía.</p>}
   <details><summary>Nueva tarea de seguimiento</summary>
    <form method="post" action="/api/admin/direccion/crm" className="crm-form">
     <input type="hidden" name="account_id" value={a.id}/><input type="hidden" name="action" value="customer_task_add"/>
     <TextField label="Acción requerida" name="title" maxLength={250} minLength={2} placeholder="Ej. completar onboarding con champion" isRequired />
     <DatePicker label="Fecha límite" name="due_on" /><Button type="submit">Crear tarea</Button>
    </form>
   </details>
  </section>}
  <section className="crm-card" id="historial">
   <div className="crm-section-title"><BookOpen size={20} aria-hidden="true"/><h2>Historial de actividades</h2></div>
   {!activities.length?<p>Sin actividades registradas.</p>:<ol className="crm-timeline">
    {activities.map(e=><li key={e.id}>
      <b>{e.kind==='created'?'Prospecto creado':e.kind==='stage_change'?'Cambio de etapa':e.kind==='note'?'Nota':'Actividad'}</b>
      <span className="crm-muted"> · {date(e.created_at)}</span>
      {e.kind==='stage_change'&&<p className="crm-muted">{String(e.metadata?.from??'')} → {String(e.metadata?.to??'')}</p>}
      {e.body&&<p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}} translate="no">{e.body}</p>}
    </li>)}
   </ol>}
  </section>
  <section className="crm-card"><div className="crm-section-title"><UsersRound size={20} aria-hidden="true"/><h2>Alertas abiertas</h2></div>
   {!alerts.length?<p>Sin alertas pendientes de este registro.</p>:<ul>
    {alerts.map(x=><li key={x.id}><span className={'crm-dot '+(x.severity==='critical'?'critical':x.severity==='warning'?'warning':'info')} aria-hidden="true"/><b>{ALERT_LABELS[x.kind as AlertKind]??x.kind}</b> · Prioridad {x.severity} · {date(x.created_at)}</li>)}
   </ul>}
  </section>
 </main></LocalizedContent>;
}

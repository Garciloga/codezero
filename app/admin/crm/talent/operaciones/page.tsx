import Link from 'next/link';
import CaseSessions from './case-sessions';
import CaseAgreements from './case-agreements';
import CaseOutcomes from './case-outcomes';
import {randomUUID} from 'node:crypto';
import {serviceBillingMode} from '../../../../../lib/talent/employer-commercial-billing';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import { Button, DatePicker, Select, TextArea, TextField } from "../../../../ui";
export const dynamic='force-dynamic';
export const metadata={title:'Headhunting · Mesa de operaciones · Garciloga',robots:{index:false,follow:false},referrer:'no-referrer'};
const stageLabel:Record<string,string>={sourced:'Identificado',contacted:'Contactado',screened:'Filtrado',evaluating:'En evaluación',presented:'Presentado',interviewing:'Entrevistas',finalist:'Finalista',selected:'Seleccionado',hired:'Contratado',rejected:'Descartado',withdrawn:'Retirado'};
const stageList=Object.entries(stageLabel).filter(([key])=>key!=='hired');
const statusLabel:Record<string,string>={requested:'Por cotizar',quoted:'Cotizado',approved:'Autorizado',in_progress:'Búsqueda abierta',shortlist_ready:'Shortlist presentada',completed:'Cerrado',rejected:'Rechazado',canceled:'Cancelado'};
const followupStates:Record<string,string[]>={onboarding:['active','exited','replacement_requested'],active:['exited','replacement_requested','closed'],exited:['replacement_requested','closed'],replacement_requested:['replacement_started','closed'],replacement_started:['replaced','closed'],replaced:['closed'],closed:[]};
const money=(value:number,currency:string)=>new Intl.NumberFormat('es-MX',{style:'currency',currency}).format(value/100);
const flex={display:'grid',gap:10} as const;
const smallCard={padding:16,border:'1px solid var(--border, #a6b8ad)',borderRadius:14,display:'grid',gap:8} as const;
export default async function TalentOperations({searchParams}:{searchParams:Promise<{case?:string;result?:string}>}){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const admin=createAdminSupabase();
 const {case:caseId,result}=await searchParams;
 const requests=await admin.from('talent_employer_requests')
  .select('id,organization_id,position_title,status,openings,quoted_fee_cents,quoted_currency,quoted_fee_model,created_at')
  .order('created_at',{ascending:false}).limit(200);
 if(requests.error)throw Error('TALENT_OPERATIONS_UNAVAILABLE');
 const selected=isUuid(caseId)?requests.data?.find(r=>r.id===caseId):null;
 if(!selected)return <main className="wrap" style={{maxWidth:1350}}>
  <header className="gx-heading"><p className="gx-eyebrow"><Link href="/admin/crm/talent">Harkat · Talent</Link></p><h1>Mesa de operaciones · Headhunting 360°</h1><p>Elige un encargo para administrar candidatos, actividades, ofertas y contrataciones.</p></header>
  <section className="card"><h2>Encargos</h2>{requests.data?.length?requests.data.map(r=><p key={r.id}>
   <Link href={'/admin/crm/talent/operaciones?case='+r.id}>{r.position_title} · {statusLabel[r.status]??r.status}</Link>
  </p>):<p className="gds-empty-inline">Aún no hay encargos empresariales.</p>}</section>
 </main>;
 const [links,people,activities,sessions,feedback,offers,hires,events,fees,invoices,agreements]=await Promise.all([
  admin.from('talent_employer_candidate_links').select('id,candidate_id,consent_status,pipeline_stage,published_at').eq('request_id',selected.id).limit(500),
  admin.from('talent_network_candidates').select('id,display_name,skills,status').limit(2000),
  admin.from('talent_employer_case_activities').select('id,link_id,kind,status,summary,private_details,next_step,due_at,created_at').eq('request_id',selected.id).order('created_at',{ascending:false}).limit(200),
  admin.from('talent_employer_case_sessions').select('id,link_id,kind,title,instructions,criteria,scheduled_at,duration_minutes,status,score,result_summary,private_notes,evidence_id,created_at').eq('request_id',selected.id).order('created_at',{ascending:false}).limit(200),
  admin.from('talent_employer_client_feedback').select('id,link_id,decision,note,created_at').eq('request_id',selected.id).order('created_at',{ascending:false}).limit(100),
  admin.from('talent_employer_offers').select('id,link_id,job_title,salary_cents,currency,salary_period,proposed_start_date,guarantee_days,terms,status,candidate_decision,decline_reason,created_at').eq('request_id',selected.id).order('created_at',{ascending:false}).limit(100),
  admin.from('talent_employer_hires').select('id,link_id,offer_id,start_date,guarantee_end_at,status,hired_at').eq('request_id',selected.id).order('hired_at',{ascending:false}).limit(100),
  admin.from('talent_employer_hire_events').select('id,hire_id,kind,summary,next_action_at,created_at').eq('request_id',selected.id).order('created_at',{ascending:false}).limit(200),
  admin.from('talent_employer_fee_milestones').select('id,kind,due_when,description,amount_cents,currency,status,created_at').eq('request_id',selected.id).order('created_at',{ascending:false}).limit(100),
  admin.from('talent_employer_service_invoices').select('id,milestone_id,invoice_id,mode,state,amount_cents,currency,tax_cents,total_cents,refunded_cents,sent_at,created_at').eq('request_id',selected.id).order('created_at',{ascending:false}).limit(100),
  admin.from('talent_employer_service_agreements').select('id,version,position_title,fee_cents,currency,fee_model,terms,status,proposed_at,resolved_at').eq('request_id',selected.id).order('version',{ascending:false}).limit(30)
 ]);
 if([links,people,activities,sessions,feedback,offers,hires,events,fees,invoices,agreements].some(x=>x.error))throw Error('TALENT_OPERATIONS_UNAVAILABLE');
 const names=new Map((people.data??[]).map(p=>[p.id,p.display_name]));
 const byLink=new Map((links.data??[]).map(l=>[l.id,names.get(l.candidate_id)??'Persona privada']));
 const hiresCount=(hires.data??[]).filter(h=>h.status!=='replaced').length;
 const byInvoiceMilestone=new Map((invoices.data??[]).map(x=>[x.milestone_id,x]));
 const plannedNet=(fees.data??[]).filter(x=>x.status!=='void').reduce((s,x)=>s+Number(x.amount_cents),0);
 const billingMode=serviceBillingMode();
 const canWork=selected&&['in_progress','shortlist_ready','approved'].includes(selected.status);
 const candidateOptions=(links.data??[]).filter(l=>l.consent_status==='accepted'&&!!l.published_at).map(l=>({id:l.id,label:byLink.get(l.id)??'Persona privada',stage:l.pipeline_stage}));
 return <main className="wrap" style={{maxWidth:1350}}>
  <header>
   <p><Link href="/admin/crm">Harkat</Link> · <Link href="/admin/crm/talent">Solicitudes Talent</Link> · Mesa de operaciones</p>
   <header className="gx-heading"><h1>Garciloga Talent · Headhunting 360°</h1></header>
   <p>Tu centro privado para búsqueda, entrevistas, filtros, decisiones empresariales, ofertas, contratación, incorporación y garantías. Ningún candidato puede postularse directamente y ninguna decisión es automática.</p>
  </header>
  {result&&<p role="status" className="card">Operación registrada: {result.replaceAll('_',' ')}.</p>}
  <section className="card"><h2>Encargos empresariales</h2>
   {!requests.data?.length?<p>Sin solicitudes. Cuando una empresa contrate Talent aparecerá aquí.</p>:
   <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{requests.data.map(r=><Link key={r.id}
    href={'/admin/crm/talent/operaciones?case='+encodeURIComponent(r.id)}
    className="btn secondary" aria-current={r.id===selected?.id?'page':undefined}>{r.position_title} · {statusLabel[r.status]??r.status}</Link>)}</div>}
  </section>
  {selected&&<><section className="card" style={flex}>
   <h2>{selected.position_title}</h2>
   <p><strong>Estado:</strong> {statusLabel[selected.status]??selected.status} · <strong>Plazas:</strong> {selected.openings} · <strong>Contratados:</strong> {hiresCount}</p>
   <p><strong>Honorarios acordados:</strong> {selected.quoted_fee_cents&&selected.quoted_currency?money(Number(selected.quoted_fee_cents),selected.quoted_currency):'Pendientes'}</p>
   <p><Link href={'/admin/crm/talent?case='+encodeURIComponent(selected.id)}>Ver solicitud y expediente de evidencias</Link> · <Link href="/admin/talent/sourcing">Buscar talento en red privada</Link> · <Link href={'/admin/crm/headhunting/operador?case='+encodeURIComponent(selected.id)}>Briefing, scorecards y postcontratación 30/60/90</Link> · <Link href="/admin/crm/headhunting/agenda">Agenda y SLA</Link></p>
  </section>
  <CaseOutcomes startedAt={selected.created_at} openings={selected.openings} currency={selected.quoted_currency??'MXN'} links={links.data??[]} hires={hires.data??[]} invoices={invoices.data??[]}/>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,490px),1fr))',gap:18}}>
   <section className="card" style={flex}><h2>1 · Prospección y seguimiento</h2>
    {canWork&&<form action="/api/admin/crm/talent/operations" method="post" style={flex}>
      <input type="hidden" name="action" value="activity"/><input type="hidden" name="requestId" value={selected.id}/>
      <Select label="Tipo de actividad" name="kind" options={[{ id: "sourcing", label: "Búsqueda / prospección" }, { id: "outreach", label: "Contacto personal" }, { id: "screening", label: "Filtro inicial" }, { id: "interview", label: "Entrevista" }, { id: "assessment", label: "Evaluación" }, { id: "roleplay", label: "Roleplay" }, { id: "reference", label: "Referencias autorizadas" }, { id: "client_meeting", label: "Reunión empresarial" }, { id: "negotiation", label: "Negociación" }, { id: "followup", label: "Seguimiento" }]} />
      <Select label="Persona (opcional)" name="linkId" options={[{ id: "", label: "Actividad de todo el encargo" }, ...(links.data??[]).map((l) => ({ id: String(l.id), label: String(byLink.get(l.id)) }))]} />
      <Select label="Estado" name="status" options={[{ id: "planned", label: "Programado" }, { id: "in_progress", label: "En proceso" }, { id: "completed", label: "Realizado" }]} />
      <TextField label="Resumen" name="summary" maxLength={2000} minLength={8} placeholder="Acción u observación verificable" isRequired />
      <TextArea label="Notas privadas" name="privateDetails" maxLength={3000} placeholder="Solo para ti; nunca se comparten a la empresa" rows={2} />
      <TextField label="Siguiente acción" name="nextStep" maxLength={350} />
      <DatePicker label="Fecha de compromiso" name="dueAt" />
      <TextField label="Tiempo real invertido (minutos; 0 si no se registró)" name="minutesSpent" defaultValue={String(0)} inputMode="numeric" />
      <Button type="submit">Registrar actividad</Button>
    </form>}
    {(activities.data??[]).length===0?<p>Aún no hay actividad registrada.</p>:
      <div style={flex}>{(activities.data??[]).map(a=><article key={a.id} style={smallCard}>
       <p><strong>{a.kind}</strong> · {a.status} · {a.link_id?byLink.get(a.link_id):'Todo el encargo'}</p>
       <p>{a.summary}</p>{a.private_details&&<p><small>Privado: {a.private_details}</small></p>}
       {a.next_step&&<p>Siguiente paso: {a.next_step}</p>}
       {a.due_at&&<small>Fecha: {new Date(a.due_at).toLocaleDateString('es-MX')}</small>}
      </article>)}</div>}
   </section>
   <section className="card" style={flex}><h2>2 · Embudo de candidatos</h2>
    {(links.data??[]).length===0?<p>Sin invitaciones. Añade candidatos mediante Sourcing privado y el expediente de la solicitud.</p>:
    <div style={flex}>{(links.data??[]).map(l=><article key={l.id} style={smallCard}>
     <h3>{byLink.get(l.id)}</h3><p>Consentimiento: {l.consent_status} · Presentación: {l.published_at?'Publicada':'Privada'}</p>
     <p>Etapa: <strong>{stageLabel[l.pipeline_stage]??l.pipeline_stage}</strong></p>
     {canWork&&<form action="/api/admin/crm/talent/operations" method="post" style={flex}>
      <input type="hidden" name="action" value="stage"/><input type="hidden" name="requestId" value={selected.id}/>
      <input type="hidden" name="linkId" value={l.id}/>
      <Select label="Cambiar etapa" name="stage" defaultValue={l.pipeline_stage} options={[...stageList.map(([k,v]) => ({ id: String(k), label: String(v) }))]} />
      <Button variant="secondary" type="submit">Actualizar embudo</Button>
     </form>}
    </article>)}</div>}
   </section>
   <CaseSessions requestId={selected.id} canWork={!!canWork}
    candidates={candidateOptions.map(c=>({id:c.id,label:c.label}))} sessions={sessions.data??[]}/>
   <section className="card" style={flex}><h2>3 · Retroalimentación empresarial</h2>
    {(feedback.data??[]).length===0?<p>La empresa todavía no ha comunicado su evaluación de los candidatos.</p>:
     <div style={flex}>{(feedback.data??[]).map(item=><article key={item.id} style={smallCard}>
      <strong>{byLink.get(item.link_id)} · {item.decision}</strong><p>{item.note}</p>
      <small>{new Date(item.created_at).toLocaleString('es-MX')}</small>
     </article>)}</div>}
   </section>
   <section className="card" style={flex}><h2>4 · Ofertas y negociación</h2>
    {canWork&&candidateOptions.length>0&&<form action="/api/admin/crm/talent/operations" method="post" style={flex}>
     <input type="hidden" name="action" value="offer"/><input type="hidden" name="requestId" value={selected.id}/>
     <Select label="Finalista" name="linkId" options={[...candidateOptions.map((c) => ({ id: String(c.id), label: String(`${c.label} · ${stageLabel[c.stage]??c.stage}`) }))]} />
     <TextField label="Posición de la oferta" name="jobTitle" maxLength={160} minLength={2} defaultValue={selected.position_title} isRequired />
     <TextField label="Salario propuesto" name="salary" isRequired inputMode="decimal" />
     <Select label="Moneda" name="currency" options={[{ id: "MXN", label: "MXN" }, { id: "USD", label: "USD" }]} />
     <Select label="Periodicidad" name="salaryPeriod" options={[{ id: "month", label: "Mensual" }, { id: "year", label: "Anual" }]} />
     <DatePicker label="Fecha tentativa de inicio" name="startDate" />
     <TextField label="Días de garantía de reemplazo (0 = sin garantía)" name="guaranteeDays" defaultValue={String(0)} inputMode="numeric" />
     <TextArea label="Condiciones de la oferta" name="terms" maxLength={6000} minLength={15} isRequired rows={4} />
     <Button type="submit">Preparar oferta</Button>
    </form>}
    {(offers.data??[]).length===0?<p>No hay ofertas todavía.</p>:(offers.data??[]).map(o=><article key={o.id} style={smallCard}>
      <h3>{o.job_title} · {byLink.get(o.link_id)}</h3>
      <p>{money(Number(o.salary_cents),o.currency)} / {o.salary_period==='month'?'mes':'año'} · {o.status}</p>
      <p>{o.terms}</p>{o.status==='declined'&&o.decline_reason&&<p><strong>Motivo del cliente:</strong> {o.decline_reason}</p>}<small>Garantía: {o.guarantee_days} días · Respuesta del candidato: <strong>{o.candidate_decision==='accepted'?'Aceptó':o.candidate_decision==='declined'?'Rechazó':'Pendiente'}</strong></small>
      {['draft','presented','authorized'].includes(o.status)&&<form action="/api/admin/crm/talent/operations" method="post">
       <input type="hidden" name="requestId" value={selected.id}/><input type="hidden" name="offerId" value={o.id}/>
       <input type="hidden" name="action" value={o.status==='draft'?'publish_offer':'withdraw_offer'}/>
       <Button variant="secondary" type="submit">{o.status==='draft'?'Enviar oferta para autorización de empresa':'Retirar oferta'}</Button>
      </form>}
      {o.status==='authorized'&&o.candidate_decision==='accepted'&&<form action="/api/admin/crm/talent/operations" method="post" style={flex}>
       <input type="hidden" name="action" value="hire"/><input type="hidden" name="requestId" value={selected.id}/>
       <input type="hidden" name="offerId" value={o.id}/>
       <DatePicker label="Fecha real de inicio" name="startDate" defaultValue={o.proposed_start_date??undefined} mark="required" />
       <Button type="submit">Confirmar contratación autorizada</Button>
      </form>}
    </article>)}
   </section>
  </div>
  <CaseAgreements requestId={selected.id} positionTitle={selected.position_title}
   currency={selected.quoted_currency??'MXN'} feeCents={Number(selected.quoted_fee_cents??0)}
   feeModel={selected.quoted_fee_model??'pendiente'} canWork={!!canWork} agreements={agreements.data??[]}/>
  <section className="card" style={flex}><h2>5 · Honorarios, anticipos y pagos por éxito</h2>
   <p>El importe máximo es el aprobado por la empresa. Los hitos permiten distribuir la cotización entre anticipo, avance y contratación. No se genera ningún pago automático ni se usa un IVA fijo.</p>
   <p><Link href="/api/admin/crm/talent/finance/export?mode=live">Exportar conciliación Stripe LIVE (CSV)</Link> ·
    <Link href="/api/admin/crm/talent/finance/export?mode=test"> Exportar pruebas Stripe TEST (CSV)</Link></p>
   <p><strong>Total cotizado sin impuestos:</strong> {selected.quoted_fee_cents!=null&&selected.quoted_currency?money(Number(selected.quoted_fee_cents),selected.quoted_currency):'Pendiente'} · <strong>Asignado a hitos:</strong> {money(plannedNet,selected.quoted_currency??'MXN')} · <strong>Restante:</strong> {money(Math.max(0,Number(selected.quoted_fee_cents??0)-plannedNet),selected.quoted_currency??'MXN')}</p>
   {selected.quoted_fee_cents!=null&&canWork&&<form action="/api/admin/crm/talent/finance" method="post" style={{display:'grid',gap:10,maxWidth:670}}>
    <input type="hidden" name="action" value="plan"/><input type="hidden" name="requestId" value={selected.id}/>
    <input type="hidden" name="milestoneKey" value={randomUUID()}/>
    <Select label="Concepto" name="kind" options={[{ id: "fixed", label: "Honorario fijo" }, { id: "retainer", label: "Anticipo / retainer" }, { id: "interim", label: "Entrega intermedia" }, { id: "success", label: "Honorario por contratación" }]} />
    <Select label="Se vuelve exigible cuando" name="dueWhen" options={[{ id: "accepted", label: "La empresa acepta la propuesta" }, { id: "search_started", label: "Comienza la búsqueda" }, { id: "hire_confirmed", label: "Se confirma contratación" }, { id: "manual", label: "Se acuerda el hito manualmente" }]} />
    <TextField label="Descripción" name="description" maxLength={350} minLength={8} placeholder="Anticipo del servicio empresarial" isRequired />
    <label>Importe antes de impuestos ({selected.quoted_currency??'MXN'})<input name="amount" type="number" min="0.01" step="0.01" required/></label>
    <Button type="submit">Registrar hito sin cobrar</Button>
   </form>}
   {(fees.data??[]).length===0?<p>Todavía no hay hitos; la aceptación comercial no crea facturas automáticamente.</p>:
    <div style={{display:'grid',gap:16}}>{(fees.data??[]).map(fee=>{
      const invoice=byInvoiceMilestone.get(fee.id);
      return <article key={fee.id} style={smallCard}>
       <h3>{fee.description} · {money(Number(fee.amount_cents),fee.currency)}</h3>
       <p>{fee.kind} · Exigible: {fee.due_when} · Estado: <strong>{fee.status}</strong></p>
       {fee.status==='planned'&&<form action="/api/admin/crm/talent/finance" method="post">
        <input name="action" type="hidden" value="approve"/><input name="requestId" type="hidden" value={selected.id}/>
        <input name="milestoneId" type="hidden" value={fee.id}/>
        <Button variant="secondary" type="submit">Aprobar hito para facturar (validar vencimiento)</Button>
       </form>}
       {billingMode&&fee.status==='approved'&&(!invoice||invoice.state==='preparing')&&<form action="/api/admin/crm/talent/finance" method="post" style={{display:'grid',gap:8}}>
        <input name="action" type="hidden" value="prepare"/><input name="requestId" type="hidden" value={selected.id}/>
        <input name="milestoneId" type="hidden" value={fee.id}/>
        <p><strong>Preparar factura en Stripe {billingMode==='test'?'TEST':'LIVE'}</strong>. El comprador solo recibe enlace después de finalizarla.</p>
        <TextField label="Razón social" name="billingName" maxLength={150} minLength={3} isRequired />
        <TextField label="Correo de facturación" name="billingEmail" maxLength={255} isRequired type="email" />
        <TextField label="Calle y número" name="billingLine1" maxLength={160} minLength={5} isRequired />
        <TextField label="Ciudad" name="billingCity" maxLength={90} minLength={2} isRequired />
        <TextField label="Estado" name="billingState" maxLength={90} minLength={2} isRequired />
        <TextField label="Código postal de México" name="billingPostalCode" maxLength={5} isRequired />
        <Button variant="secondary" type="submit">Preparar borrador en Stripe {billingMode==='test'?'TEST':'LIVE'}</Button>
       </form>}
       {invoice&&<section style={{display:'grid',gap:8,paddingTop:8}}>
        <p>Factura <strong>{invoice.mode.toUpperCase()}</strong> · Estado Stripe: <strong>{invoice.state}</strong>
         {invoice.sent_at?' · Enviada manualmente':''}</p>
        {invoice.tax_cents!=null&&<p>Impuestos calculados por Stripe: {money(Number(invoice.tax_cents),invoice.currency)}</p>}
        {invoice.total_cents!=null&&<p>Total: {money(Number(invoice.total_cents),invoice.currency)}</p>}
        {Number(invoice.refunded_cents)>0&&<p>Reembolsos reportados: {money(Number(invoice.refunded_cents),invoice.currency)}</p>}
        {billingMode===invoice.mode&&invoice.invoice_id&&
         ['open','payment_failed','paid','uncollectible'].includes(invoice.state)&&
         <form method="post" action="/api/admin/crm/talent/finance">
          <input type="hidden" name="requestId" value={selected.id}/>
          <input type="hidden" name="milestoneId" value={fee.id}/>
          <input type="hidden" name="action" value="reconcile"/>
          <Button variant="secondary" type="submit">Consultar Stripe y conciliar estado</Button>
          <small>Solo lectura en Stripe. No crea nuevos cobros. Los reembolsos se confirman por webhook firmado.</small>
         </form>}
        {billingMode===invoice.mode&&['draft','open','payment_failed'].includes(invoice.state)&&<div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
         {invoice.state==='draft'&&<form method="post" action="/api/admin/crm/talent/finance">
          <input type="hidden" name="requestId" value={selected.id}/><input type="hidden" name="milestoneId" value={fee.id}/><input type="hidden" name="action" value="finalize"/>
          <Button variant="secondary" type="submit">Finalizar con Stripe Tax</Button>
         </form>}
         {invoice.state==='open'&&!invoice.sent_at&&<form method="post" action="/api/admin/crm/talent/finance">
          <input type="hidden" name="requestId" value={selected.id}/><input type="hidden" name="milestoneId" value={fee.id}/><input type="hidden" name="action" value="send"/>
          <Button variant="secondary" type="submit">Enviar factura al contacto de facturación</Button>
         </form>}
         {['open','payment_failed'].includes(invoice.state)&&<form method="post" action="/api/admin/crm/talent/finance">
          <input type="hidden" name="requestId" value={selected.id}/><input type="hidden" name="milestoneId" value={fee.id}/><input type="hidden" name="action" value="void"/>
          <Button variant="secondary" type="submit">Anular factura sin cobrar</Button>
         </form>}
        </div>}
       </section>}
      </article>;
     })}</div>}
   {!billingMode&&<p>El cobro online se habilitará únicamente cuando se configuren de forma explícita Stripe Tax, webhook firmado y la bandera del entorno correspondiente. La planeación y aprobación de hitos ya funciona sin Stripe.</p>}
  </section>
  <section className="card" style={flex}><h2>6 · Incorporación, permanencia y garantías</h2>
   {!hires.data?.length?<p>Una vez que una empresa autorice una oferta y confirmes la contratación aparecerá el seguimiento aquí.</p>:
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,430px),1fr))',gap:16}}>{hires.data.map(h=><article key={h.id} style={smallCard}>
    <h3>{byLink.get(h.link_id)??'Candidato del expediente'}</h3>
    <p><strong>Estado:</strong> {h.status} · Inicio: {h.start_date} · Garantía hasta: {h.guarantee_end_at??'No contratada'}</p>
    {(followupStates[h.status]??[]).length>0&&<form action="/api/admin/crm/talent/operations" method="post" style={flex}>
     <input name="action" type="hidden" value="hire_status"/><input name="requestId" type="hidden" value={selected.id}/>
     <input name="hireId" type="hidden" value={h.id}/>
     <Select label="Actualizar incorporación" name="status" options={[...followupStates[h.status].map((s) => ({ id: String(s), label: String(s) }))]} />
     <Button variant="secondary" type="submit">Guardar estado</Button>
    </form>}
    <form action="/api/admin/crm/talent/operations" method="post" style={flex}>
     <input name="action" type="hidden" value="hire_event"/><input name="requestId" type="hidden" value={selected.id}/>
     <input name="hireId" type="hidden" value={h.id}/>
     <Select label="Tipo de seguimiento" name="kind" options={[{ id: "onboarding", label: "Onboarding" }, { id: "checkin", label: "Revisión periódica" }, { id: "feedback", label: "Retroalimentación" }, { id: "risk", label: "Riesgo" }, { id: "replacement_started", label: "Inicio de reemplazo" }, { id: "replacement_completed", label: "Reemplazo concluido" }, { id: "closure", label: "Cierre" }]} />
     <TextArea label="Resultado y próxima acción" name="summary" maxLength={2000} minLength={8} isRequired rows={3} />
     <DatePicker label="Próxima fecha" name="nextActionAt" />
     <label><input name="visibleToEmployer" type="checkbox" value="yes"/> Compartir esta síntesis con la empresa (sin datos privados)</label>
     <Button variant="secondary" type="submit">Registrar seguimiento</Button>
    </form>
    {(events.data??[]).filter(e=>e.hire_id===h.id).map(e=><p key={e.id}><strong>{e.kind}</strong> · {e.summary} <small>{new Date(e.created_at).toLocaleDateString('es-MX')}</small></p>)}
   </article>)}</div>}
  </section></>}
 </main>;
}

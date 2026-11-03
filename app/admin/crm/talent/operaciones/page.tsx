import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isUuid} from '../../../../../lib/workspace-sandbox';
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
  <header><p><Link href="/admin/crm/talent">CRM Talent</Link></p><h1>Mesa de operaciones · Headhunting 360°</h1><p>Elige un encargo para administrar candidatos, actividades, ofertas y contrataciones.</p></header>
  <section className="card"><h2>Encargos</h2>{requests.data?.length?requests.data.map(r=><p key={r.id}>
   <Link href={'/admin/crm/talent/operaciones?case='+r.id}>{r.position_title} · {statusLabel[r.status]??r.status}</Link>
  </p>):<p>Aún no hay encargos empresariales.</p>}</section>
 </main>;
 const [links,people,activities,feedback,offers,hires,events]=await Promise.all([
  admin.from('talent_employer_candidate_links').select('id,candidate_id,consent_status,pipeline_stage,published_at').eq('request_id',selected.id).limit(500),
  admin.from('talent_network_candidates').select('id,display_name,skills,status').limit(2000),
  admin.from('talent_employer_case_activities').select('id,link_id,kind,status,summary,private_details,next_step,due_at,created_at').eq('request_id',selected.id).order('created_at',{ascending:false}).limit(200),
  admin.from('talent_employer_client_feedback').select('id,link_id,decision,note,created_at').eq('request_id',selected.id).order('created_at',{ascending:false}).limit(100),
  admin.from('talent_employer_offers').select('id,link_id,job_title,salary_cents,currency,salary_period,proposed_start_date,guarantee_days,terms,status,created_at').eq('request_id',selected.id).order('created_at',{ascending:false}).limit(100),
  admin.from('talent_employer_hires').select('id,link_id,offer_id,start_date,guarantee_end_at,status,hired_at').eq('request_id',selected.id).order('hired_at',{ascending:false}).limit(100),
  admin.from('talent_employer_hire_events').select('id,hire_id,kind,summary,next_action_at,created_at').eq('request_id',selected.id).order('created_at',{ascending:false}).limit(200)
 ]);
 if([links,people,activities,feedback,offers,hires,events].some(x=>x.error))throw Error('TALENT_OPERATIONS_UNAVAILABLE');
 const names=new Map((people.data??[]).map(p=>[p.id,p.display_name]));
 const byLink=new Map((links.data??[]).map(l=>[l.id,names.get(l.candidate_id)??'Persona privada']));
 const hiresCount=(hires.data??[]).filter(h=>h.status!=='replaced').length;
 const canWork=selected&&['in_progress','shortlist_ready','approved'].includes(selected.status);
 const candidateOptions=(links.data??[]).filter(l=>l.consent_status==='accepted').map(l=>({id:l.id,label:byLink.get(l.id)??'Persona privada',stage:l.pipeline_stage}));
 return <main className="wrap" style={{maxWidth:1350}}>
  <header>
   <p><Link href="/admin/crm">CRM</Link> · <Link href="/admin/crm/talent">Solicitudes Talent</Link> · Mesa de operaciones</p>
   <h1>Garciloga Talent · Headhunting 360°</h1>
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
   <p><Link href={'/admin/crm/talent?case='+encodeURIComponent(selected.id)}>Ver solicitud y expediente de evidencias</Link> · <Link href="/admin/talent/sourcing">Buscar talento en red privada</Link></p>
  </section>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,490px),1fr))',gap:18}}>
   <section className="card" style={flex}><h2>1 · Prospección y seguimiento</h2>
    {canWork&&<form action="/api/admin/crm/talent/operations" method="post" style={flex}>
      <input type="hidden" name="action" value="activity"/><input type="hidden" name="requestId" value={selected.id}/>
      <label>Tipo de actividad<select name="kind">
       <option value="sourcing">Búsqueda / prospección</option><option value="outreach">Contacto personal</option><option value="screening">Filtro inicial</option>
       <option value="interview">Entrevista</option><option value="assessment">Evaluación</option><option value="roleplay">Roleplay</option>
       <option value="reference">Referencias autorizadas</option><option value="client_meeting">Reunión empresarial</option>
       <option value="negotiation">Negociación</option><option value="followup">Seguimiento</option>
      </select></label>
      <label>Persona (opcional)<select name="linkId"><option value="">Actividad de todo el encargo</option>{(links.data??[]).map(l=><option key={l.id} value={l.id}>{byLink.get(l.id)}</option>)}</select></label>
      <label>Estado<select name="status"><option value="planned">Programado</option><option value="in_progress">En proceso</option><option value="completed">Realizado</option></select></label>
      <label>Resumen<input name="summary" minLength={8} maxLength={2000} required placeholder="Acción u observación verificable"/></label>
      <label>Notas privadas<textarea name="privateDetails" rows={2} maxLength={3000} placeholder="Solo para ti; nunca se comparten a la empresa"/></label>
      <label>Siguiente acción<input name="nextStep" maxLength={350}/></label>
      <label>Fecha de compromiso<input type="date" name="dueAt"/></label>
      <button className="btn">Registrar actividad</button>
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
      <label>Cambiar etapa<select name="stage" defaultValue={l.pipeline_stage}>{stageList.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <button className="btn secondary">Actualizar embudo</button>
     </form>}
    </article>)}</div>}
   </section>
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
     <label>Finalista<select name="linkId">{candidateOptions.map(c=><option key={c.id} value={c.id}>{c.label} · {stageLabel[c.stage]??c.stage}</option>)}</select></label>
     <label>Posición de la oferta<input name="jobTitle" defaultValue={selected.position_title} required minLength={2} maxLength={160}/></label>
     <label>Salario propuesto<input name="salary" type="number" step="0.01" min="0.01" required/></label>
     <label>Moneda<select name="currency"><option value="MXN">MXN</option><option value="USD">USD</option></select></label>
     <label>Periodicidad<select name="salaryPeriod"><option value="month">Mensual</option><option value="year">Anual</option></select></label>
     <label>Fecha tentativa de inicio<input name="startDate" type="date"/></label>
     <label>Días de garantía de reemplazo (0 = sin garantía)<input name="guaranteeDays" type="number" min={0} max={365} defaultValue={0}/></label>
     <label>Condiciones de la oferta<textarea name="terms" minLength={15} maxLength={6000} rows={4} required/></label>
     <button className="btn">Preparar oferta</button>
    </form>}
    {(offers.data??[]).length===0?<p>No hay ofertas todavía.</p>:(offers.data??[]).map(o=><article key={o.id} style={smallCard}>
      <h3>{o.job_title} · {byLink.get(o.link_id)}</h3>
      <p>{money(Number(o.salary_cents),o.currency)} / {o.salary_period==='month'?'mes':'año'} · {o.status}</p>
      <p>{o.terms}</p><small>Garantía: {o.guarantee_days} días</small>
      {['draft','presented','authorized'].includes(o.status)&&<form action="/api/admin/crm/talent/operations" method="post">
       <input type="hidden" name="requestId" value={selected.id}/><input type="hidden" name="offerId" value={o.id}/>
       <input type="hidden" name="action" value={o.status==='draft'?'publish_offer':'withdraw_offer'}/>
       <button className="btn secondary">{o.status==='draft'?'Enviar oferta para autorización de empresa':'Retirar oferta'}</button>
      </form>}
      {o.status==='authorized'&&<form action="/api/admin/crm/talent/operations" method="post" style={flex}>
       <input type="hidden" name="action" value="hire"/><input type="hidden" name="requestId" value={selected.id}/>
       <input type="hidden" name="offerId" value={o.id}/>
       <label>Fecha real de inicio<input name="startDate" type="date" defaultValue={o.proposed_start_date??undefined} required/></label>
       <button className="btn">Confirmar contratación autorizada</button>
      </form>}
    </article>)}
   </section>
  </div>
  <section className="card" style={flex}><h2>5 · Incorporación, permanencia y garantías</h2>
   {!hires.data?.length?<p>Una vez que una empresa autorice una oferta y confirmes la contratación aparecerá el seguimiento aquí.</p>:
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,430px),1fr))',gap:16}}>{hires.data.map(h=><article key={h.id} style={smallCard}>
    <h3>{byLink.get(h.link_id)??'Candidato del expediente'}</h3>
    <p><strong>Estado:</strong> {h.status} · Inicio: {h.start_date} · Garantía hasta: {h.guarantee_end_at??'No contratada'}</p>
    {(followupStates[h.status]??[]).length>0&&<form action="/api/admin/crm/talent/operations" method="post" style={flex}>
     <input name="action" type="hidden" value="hire_status"/><input name="requestId" type="hidden" value={selected.id}/>
     <input name="hireId" type="hidden" value={h.id}/>
     <label>Actualizar incorporación<select name="status">{followupStates[h.status].map(s=><option key={s} value={s}>{s}</option>)}</select></label>
     <button className="btn secondary">Guardar estado</button>
    </form>}
    <form action="/api/admin/crm/talent/operations" method="post" style={flex}>
     <input name="action" type="hidden" value="hire_event"/><input name="requestId" type="hidden" value={selected.id}/>
     <input name="hireId" type="hidden" value={h.id}/>
     <label>Tipo de seguimiento<select name="kind">
      <option value="onboarding">Onboarding</option><option value="checkin">Revisión periódica</option>
      <option value="feedback">Retroalimentación</option><option value="risk">Riesgo</option>
      <option value="replacement_started">Inicio de reemplazo</option><option value="replacement_completed">Reemplazo concluido</option>
      <option value="closure">Cierre</option>
     </select></label>
     <label>Resultado y próxima acción<textarea name="summary" minLength={8} maxLength={2000} rows={3} required/></label>
     <label>Próxima fecha<input name="nextActionAt" type="date"/></label>
     <button className="btn secondary">Registrar seguimiento</button>
    </form>
    {(events.data??[]).filter(e=>e.hire_id===h.id).map(e=><p key={e.id}><strong>{e.kind}</strong> · {e.summary} <small>{new Date(e.created_at).toLocaleDateString('es-MX')}</small></p>)}
   </article>)}</div>}
  </section></>}
 </main>;
}

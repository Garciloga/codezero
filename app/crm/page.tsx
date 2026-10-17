import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { workspaceUser } from "../../lib/workspace-server";
import { isUuid, workspaceEnabled } from "../../lib/workspace-sandbox";
import { crmHealthScore } from "../../lib/crm/health";
import { crmForecast, crmFormatCents } from "../../lib/crm/forecast";
import { CRM_STAGES, CRM_LIFECYCLES, CRM_OPPORTUNITY_TYPES, CRM_PLAN_STATES, CRM_LEAD_STATES, CRM_MILESTONE_CODES, CRM_MILESTONE_STATES, crmCanWrite, crmCommercialSignals, crmAccountAlerts } from "../../lib/crm/domain";

type Account = { id:string; name:string; segment:string|null; lifecycle:string; renewal_on:string|null };
type Lead = { id:string; company_name:string; contact_name:string; email:string|null; source:string|null; status:string; converted_account_id:string|null };
type Milestone = { id:string; account_id:string; milestone_code:string; status:string; due_on:string|null; completed_at:string|null };
type Contact = { id:string; account_id:string; full_name:string; email:string|null; job_title:string|null };
type Opportunity = { id:string; account_id:string; title:string; stage:string; amount_cents:number|string; currency:string; opportunity_type:string; close_on:string|null };
type Task = { id:string; account_id:string; title:string; state:string; due_on:string|null };
type SuccessPlan = { id:string; account_id:string; title:string; objective:string; status:string; progress_percent:number; target_on:string|null };
type Evidence = { account_id:string; adoption_percent:number|null; adoption_source:string|null; adoption_observed_on:string|null; nps_rating:number|null; feedback_source:string|null; feedback_observed_on:string|null };
type OnboardingSummary = { account_id:string; milestone_count:number; completed_count:number };
type Signal = { account_id:string; last_interaction_at:string|null; overdue_open_tasks:number|string; has_active_renewal_opportunity:boolean; renewal_on:string|null };
type PipelineTotal = { stage:string; currency:string; opportunity_type:string; opportunity_count:number|string; amount_cents:number|string };
type Activity = { id:string; account_id:string; kind:string; summary:string; occurred_at:string };
type Audit = { id:number; entity_type:string; event_type:string; occurred_at:string; changes: Record<string,{ before:unknown; after:unknown }> };

const LABELS: Record<string,string> = {
  prospect:"Prospecto",onboarding:"En onboarding",customer:"Cliente",inactive:"Inactiva",
  qualification:"Calificación",discovery:"Descubrimiento",proposal:"Propuesta",
  negotiation:"Negociación",won:"Ganada",lost:"Perdida",
  open:"Abierta",done:"Completada",call:"Llamada",meeting:"Reunión",email:"Correo",note:"Nota",
  new_business:"Nuevo negocio",renewal:"Renovación",expansion:"Expansión",
  planned:"Planificado",active:"En curso",paused:"Pausado",completed:"Completado",
  new:"Nuevo lead",qualified:"Calificado",disqualified:"Descartado",converted:"Convertido",
  pending:"Pendiente",in_progress:"En proceso",
  kickoff:"Reunión inicial",configuration:"Configuración",training:"Capacitación",go_live:"Puesta en marcha",
};

const money = (cents:number|string,currency:string) =>
  crmFormatCents(String(cents),currency==="USD"?"USD":"MXN");

function HiddenOrg({id}:{id:string}) { return <input type="hidden" name="organization_id" value={id}/>; }
function AccountSelect({accounts}:{accounts:Account[]}) {
  return <select name="account_id" required defaultValue=""><option value="" disabled>Selecciona una cuenta</option>
    {accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>;
}

export const dynamic = "force-dynamic";

export default async function CRMPage({
  searchParams,
}: {searchParams:Promise<{organization_id?:string;result?:string;page?:string}>}) {
  if (!workspaceEnabled()) notFound();
  const session = await workspaceUser();
  if (!session) redirect("/login");
  if (!session.user.email_confirmed_at) redirect("/dashboard");
  const db = session.supabase;
  const memberships = await db.from("organization_memberships")
    .select("organization_id,role").eq("user_id",session.user.id).eq("active",true)
    .in("role",["owner","admin","manager","supervisor"]).limit(100);
  if (memberships.error) return <main className="wrap"><h1>CRM empresarial</h1><p>No se pudieron verificar tus organizaciones.</p></main>;
  const allowed = memberships.data ?? [];
  if (!allowed.length) return <main className="wrap"><h1>CRM empresarial</h1><p>No tienes acceso comercial a ninguna organización activa.</p><Link href="/dashboard">Regresar al panel</Link></main>;
  const { data: orgs, error: orgError } = await db.from("organizations")
    .select("id,name").eq("active",true).in("id",allowed.map(m=>m.organization_id)).order("name");
  if (orgError || !orgs?.length) return <main className="wrap"><h1>CRM empresarial</h1><p>No se pudo validar la empresa seleccionada.</p></main>;
  const params = await searchParams;
  const page = typeof params.page==="string" && /^(0|[1-9][0-9]{0,3})$/.test(params.page) ? Number(params.page) : 0;
  const offset = page * 100;
  const org = isUuid(params.organization_id) && orgs.some(x=>x.id===params.organization_id)
    ? params.organization_id : orgs[0].id;
  const company = orgs.find(x=>x.id===org)!;
  const membership = allowed.find(x=>x.organization_id===org);
  const canWrite = crmCanWrite(membership?.role);
  const [accountsResult,contactsResult,oppsResult,tasksResult,activitiesResult,auditResult,plansResult,totalsResult,leadsResult,milestonesResult] = await Promise.all([
    db.from("crm_accounts").select("id,name,segment,lifecycle,renewal_on").eq("organization_id",org).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+100),
    db.from("crm_contacts").select("id,account_id,full_name,email,job_title").eq("organization_id",org).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+100),
    db.from("crm_opportunities").select("id,account_id,title,stage,amount_cents,currency,opportunity_type,close_on").eq("organization_id",org).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+100),
    db.from("crm_tasks").select("id,account_id,title,state,due_on").eq("organization_id",org).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+100),
    db.from("crm_activities").select("id,account_id,kind,summary,occurred_at").eq("organization_id",org).order("occurred_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+100),
    db.from("crm_audit").select("id,entity_type,event_type,occurred_at,changes").eq("organization_id",org).order("occurred_at",{ascending:false}).order("id",{ascending:false}).limit(20),
    db.from("crm_success_plans").select("id,account_id,title,objective,status,progress_percent,target_on").eq("organization_id",org).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+100),
    db.from("crm_pipeline_summary").select("stage,currency,opportunity_type,opportunity_count,amount_cents").eq("organization_id",org).limit(100),
    db.from("crm_leads").select("id,company_name,contact_name,email,source,status,converted_account_id").eq("organization_id",org).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+100),
    db.from("crm_onboarding_milestones").select("id,account_id,milestone_code,status,due_on,completed_at").eq("organization_id",org).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+100),
  ]);
  const ids=accountsResult.data?.slice(0,100).map(a=>a.id)??[];
  const [evidenceResult,onboardingSummaryResult]=ids.length
    ? await Promise.all([
      db.from("crm_account_evidence").select("account_id,adoption_percent,adoption_source,adoption_observed_on,nps_rating,feedback_source,feedback_observed_on")
        .eq("organization_id",org).in("account_id",ids).limit(100),
      db.from("crm_onboarding_summary").select("account_id,milestone_count,completed_count")
        .eq("organization_id",org).in("account_id",ids).limit(100),
    ])
    : [{data:[] as Evidence[],error:null},{data:[] as OnboardingSummary[],error:null}];
  const signalsResult = accountsResult.data?.length
    ? await db.from("crm_account_signals").select("account_id,last_interaction_at,overdue_open_tasks,has_active_renewal_opportunity,renewal_on")
        .eq("organization_id",org).in("account_id",ids).limit(100)
    : { data: [] as Signal[], error: null };
  if ([accountsResult,contactsResult,oppsResult,tasksResult,activitiesResult,auditResult,plansResult,totalsResult,leadsResult,milestonesResult,signalsResult,evidenceResult,onboardingSummaryResult].some(r=>r.error)) {
    return <main className="wrap"><h1>CRM empresarial</h1><p role="alert">El CRM no está disponible en esta base de datos. Falta aplicar o validar la migración CRM aislada.</p><Link href="/dashboard">Volver</Link></main>;
  }
  const accounts = (accountsResult.data ?? []).slice(0,100) as Account[];
  const contacts = (contactsResult.data ?? []).slice(0,100) as Contact[];
  const opportunities = (oppsResult.data ?? []).slice(0,100) as Opportunity[];
  const tasks = (tasksResult.data ?? []).slice(0,100) as Task[];
  const activities = (activitiesResult.data ?? []).slice(0,100) as Activity[];
  const audit = (auditResult.data ?? []) as Audit[];
  const successPlans = (plansResult.data ?? []).slice(0,100) as SuccessPlan[];
  const pipelineTotals = (totalsResult.data ?? []) as PipelineTotal[];
  const forecast = crmForecast(pipelineTotals);
  const signals = (signalsResult.data ?? []) as Signal[];
  const evidence = (evidenceResult.data ?? []) as Evidence[];
  const onboardingSummary = (onboardingSummaryResult.data ?? []) as OnboardingSummary[];
  const leads = (leadsResult.data ?? []).slice(0,100) as Lead[];
  const milestones = (milestonesResult.data ?? []).slice(0,100) as Milestone[];
  const hasNextPage = page < 9999 && [accountsResult,contactsResult,oppsResult,tasksResult,plansResult,leadsResult,milestonesResult,activitiesResult].some(result=>(result.data?.length??0)>100);
  const accountName = (id:string) => accounts.find(a=>a.id===id)?.name ?? "Cuenta fuera de la muestra";
  const stages = CRM_STAGES.map(stage=>({
    stage,
    items:opportunities.filter(o=>o.stage===stage),
  }));
  const today = new Date().toISOString().slice(0,10);

  return <main className="wrap">
    <header>
      <h1>CRM empresarial · <span translate="no">{company.name}</span></h1>
      <p>Cuentas, oportunidades y seguimiento comercial en un espacio privado por empresa.</p>
      <p><Link href="/dashboard">Volver al panel</Link></p>
      <nav aria-label="Empresas CRM">
        {orgs.map(o=><Link key={o.id} href={"/crm?organization_id="+encodeURIComponent(o.id)}
          aria-current={o.id===org?"page":undefined} style={{marginRight:14}}>{o.name}</Link>)}
      </nav>
      {params.result==="saved"&&<p role="status">Cambio CRM guardado.</p>}
      <form action="/crm/search" method="get" role="search" aria-label="Buscar cuentas y leads">
        <HiddenOrg id={org}/>
        <label>Buscar empresas en toda la cartera <input type="search" name="q" minLength={2} maxLength={80} required/></label>{" "}
        <button type="submit">Buscar en CRM</button>
      </form>
      <p><small>Página {page+1}: hasta 100 registros recientes por sección. Los indicadores de actividad cuentan solo esta página; los totales de pipeline son globales y separan monedas.</small></p>
      <p><Link href={"/crm/pipeline?organization_id="+encodeURIComponent(org)}>Explorar pipeline por etapa, tipo y moneda</Link></p>
      <nav aria-label="Paginación CRM">
        {page>0&&<Link href={"/crm?organization_id="+encodeURIComponent(org)+"&page="+(page-1)} style={{marginRight:16}}>Página anterior</Link>}
        {hasNextPage&&<Link href={"/crm?organization_id="+encodeURIComponent(org)+"&page="+(page+1)}>Página siguiente</Link>}
      </nav>
    </header>

    <section className="card" aria-label="Indicadores del CRM">
      <h2>Indicadores de la muestra</h2>
      <p>{accounts.length} cuentas · {leads.filter(l=>l.status!=="converted").length} leads sin convertir · {contacts.length} contactos · {opportunities.length} oportunidades · {tasks.filter(t=>t.state==="open").length} tareas abiertas · {tasks.filter(t=>t.state==="open"&&t.due_on&&t.due_on<today).length} vencidas</p>
      <p>Oportunidades ganadas en muestra: {opportunities.filter(o=>o.stage==="won").length}. Perdidas: {opportunities.filter(o=>o.stage==="lost").length}.</p>
      <h3>Proyección ilustrativa por moneda</h3>
      <p>Pesos aproximados por etapa: calificación 10%, descubrimiento 25%, propuesta 50%, negociación 75%. Los negocios cerrados se muestran aparte. No sustituye una previsión comercial validada.</p>
      {forecast.length?<ul>{forecast.map(x=><li key={x.currency}>
        <strong>{x.currency}</strong> · Abiertas: {crmFormatCents(x.openCents,x.currency)}
        {" · "}Abiertas ponderadas: {crmFormatCents(x.weightedOpenCents,x.currency)}
        {" · "}Ganadas: {crmFormatCents(x.wonCents,x.currency)}
        {" · "}Perdidas: {crmFormatCents(x.lostCents,x.currency)}
        {" · "}{x.openCount} abiertas
      </li>)}</ul>:<p>Sin oportunidades para proyectar.</p>}
      <h3>Reporte agregado completo por etapa y moneda</h3>
      {pipelineTotals.length?<ul>{pipelineTotals.map(t=><li key={t.stage+"-"+t.currency+"-"+t.opportunity_type}>
        {LABELS[t.stage]??t.stage} · {LABELS[t.opportunity_type]??t.opportunity_type} · {t.opportunity_count} oportunidades · {money(t.amount_cents,t.currency)}
      </li>)}</ul>:<p>Sin ingresos potenciales registrados.</p>}
    </section>

    <section className="card">
      <h2>Leads y calificación</h2>
      {leads.length?<ul>{leads.map(l=><li key={l.id}>
        <Link href={"/crm/lead/"+encodeURIComponent(l.id)+"?organization_id="+encodeURIComponent(org)}><strong>{l.company_name}</strong></Link> · {l.contact_name} · {LABELS[l.status]??l.status}
        {l.email&&<> · {l.email}</>}{l.source&&<> · origen: {l.source}</>}
        {l.status==="converted"&&<span> · cuenta creada: {accountName(l.converted_account_id??"")}</span>}
        {canWrite&&l.status!=="converted"&&<div>
          <form method="post" action="/api/crm" style={{display:"inline-block",marginRight:8}}>
            <HiddenOrg id={org}/><input type="hidden" name="action" value="set_lead_status"/><input type="hidden" name="id" value={l.id}/>
            <label>Estado <select name="status" defaultValue={l.status}>{CRM_LEAD_STATES.map(st=><option key={st} value={st}>{LABELS[st]}</option>)}</select></label>{" "}
            <button type="submit">Actualizar</button>
          </form>
          {l.status!=="disqualified"&&<form method="post" action="/api/crm" style={{display:"inline-block"}}>
            <HiddenOrg id={org}/><input type="hidden" name="action" value="convert_lead"/><input type="hidden" name="id" value={l.id}/>
            <button type="submit">Convertir a cuenta y contacto</button>
          </form>}
        </div>}
      </li>)}</ul>:<p>Aún no hay leads.</p>}
      {canWrite&&<form method="post" action="/api/crm">
        <h3>Registrar lead</h3><HiddenOrg id={org}/><input type="hidden" name="action" value="create_lead"/>
        <label>Empresa <input name="company_name" minLength={2} maxLength={160} required/></label>{" "}
        <label>Contacto <input name="contact_name" minLength={2} maxLength={160} required/></label>{" "}
        <label>Correo <input name="email" type="email" maxLength={200}/></label>{" "}
        <label>Origen <input name="source" maxLength={80}/></label>{" "}
        <label>Notas <textarea name="notes" maxLength={2000} rows={2}/></label>{" "}
        <button type="submit">Crear lead</button>
      </form>}
    </section>

    <section className="card">
      <h2>Cuentas y cartera</h2>
      {accounts.length ? <ul>{accounts.map(a=><li key={a.id}><strong>{a.name}</strong> · {LABELS[a.lifecycle]??a.lifecycle}
        {a.segment&&<> · {a.segment}</>}{a.renewal_on&&<> · renovación {a.renewal_on}</>}
        {canWrite&&<form action="/api/crm" method="post" style={{display:"inline-block",marginLeft:12}}>
          <HiddenOrg id={org}/><input type="hidden" name="action" value="update_account"/><input type="hidden" name="id" value={a.id}/>
          <label>Estado <select name="lifecycle" defaultValue={a.lifecycle}>{CRM_LIFECYCLES.map(s=><option key={s} value={s}>{LABELS[s]}</option>)}</select></label>{" "}
          <label>Renovación <input type="date" name="renewal_on" defaultValue={a.renewal_on??""}/></label>{" "}
          <button type="submit">Actualizar</button>
        </form>}</li>)}</ul>:<p>Sin cuentas registradas.</p>}
      {canWrite&&<form action="/api/crm" method="post">
        <h3>Crear cuenta</h3>
        <HiddenOrg id={org}/><input type="hidden" name="action" value="create_account"/>
        <label>Empresa <input name="name" minLength={2} maxLength={160} required/></label>{" "}
        <label>Segmento <input name="segment" maxLength={80}/></label>{" "}
        <label>Estado <select name="lifecycle" defaultValue="prospect">{CRM_LIFECYCLES.map(s=><option key={s} value={s}>{LABELS[s]}</option>)}</select></label>{" "}
        <label>Renovación <input type="date" name="renewal_on"/></label>{" "}
        <button type="submit">Agregar cuenta</button>
      </form>}
    </section>

    <section className="card">
      <h2>Señales de salud comercial</h2>
      <p>Indicador descriptivo basado únicamente en interacciones, tareas vencidas y renovaciones. No sustituye el Customer Health Score completo con métricas de adopción o satisfacción.</p>
      {accounts.length?<ul>{accounts.map(a=>{
        const signal=signals.find(s=>s.account_id===a.id);
        const health=signal?crmCommercialSignals({
          lastInteractionAt:signal.last_interaction_at,overdueOpenTasks:Number(signal.overdue_open_tasks),
          renewalOn:signal.renewal_on,hasActiveRenewalOpportunity:signal.has_active_renewal_opportunity,
        },today):null;
        const alerts = signal?crmAccountAlerts({
          lastInteractionAt:signal.last_interaction_at,overdueOpenTasks:Number(signal.overdue_open_tasks),
          renewalOn:signal.renewal_on,hasActiveRenewalOpportunity:signal.has_active_renewal_opportunity,
        },today):[];
        const alertNames: Record<string,string> = {tasks_overdue:"Tareas vencidas",renewal_attention:"Revisar renovación",stale_relationship:"Sin contacto reciente"};
        return <li key={a.id}><strong>{a.name}</strong> · {health?.score===null||!health?"Sin datos":health.score+"/100"}{alerts.length?<> · Alertas: {alerts.map(x=>alertNames[x]??x).join(", ")}</>:null}
          {health?.reasons.length?<> · {health.reasons.join("; ")}</>:null}
          {canWrite&&alerts.length>0&&<form action="/api/crm" method="post">
            <HiddenOrg id={org}/><input type="hidden" name="action" value="generate_playbook_tasks"/>
            <input type="hidden" name="account_id" value={a.id}/>
            <button type="submit">Generar seguimientos CRM</button>
          </form>}
        </li>;
      })}</ul>:<p>Registra cuentas para ver sus señales.</p>}
    </section>

    <section className="card">
      <h2>Customer Health Score · evidencia disponible</h2>
      <p>Indicador explicable construido a partir de datos del CRM. Requiere evidencia reciente de adopción o satisfacción y una cobertura mínima del 50%. No es telemetría del producto ni una predicción certificada de churn.</p>
      {accounts.length?<ul>{accounts.map(a=>{
        const ev=evidence.find(e=>e.account_id===a.id);
        const signal=signals.find(x=>x.account_id===a.id);
        const summary=onboardingSummary.find(x=>x.account_id===a.id);
        const score=crmHealthScore({
          adoptionPercent:ev?.adoption_percent,
          adoptionObservedOn:ev?.adoption_observed_on,
          feedbackRating:ev?.nps_rating,
          feedbackObservedOn:ev?.feedback_observed_on,
          completedMilestones:summary?.completed_count,
          totalMilestones:summary?.milestone_count,
          lastInteractionAt:signal?.last_interaction_at,
          overdueOpenTasks:Number(signal?.overdue_open_tasks??0),
          renewalOn:signal?.renewal_on,
          hasActiveRenewalOpportunity:signal?.has_active_renewal_opportunity??false,
        },today);
        return <li key={a.id}><strong>{a.name}</strong> · {score.score===null?"Sin evidencia suficiente":score.score+"/100"}
          {" · "}Cobertura: {score.coveragePercent}%
          <ul>{score.components.map(c=><li key={c.name}>{c.name}: {c.score===null?"Sin dato vigente":c.score+"/100"} · {c.note}</li>)}</ul>
        </li>;
      })}</ul>:<p>Registra una cuenta para medir su salud comercial.</p>}
      {canWrite&&<form action="/api/crm" method="post">
        <h3>Registrar observación de adopción</h3>
        <HiddenOrg id={org}/><input type="hidden" name="action" value="record_adoption"/>
        <label>Cuenta <AccountSelect accounts={accounts}/></label>{" "}
        <label>Adopción estimada (%) <input type="number" name="adoption_percent" min={0} max={100} step={1} required/></label>{" "}
        <label>Procedencia <select name="source"><option value="customer_reported">Reportada por cliente</option><option value="csm_observed">Observada por CSM</option></select></label>{" "}
        <label>Fecha observada <input type="date" name="observed_on" max={today} defaultValue={today} required/></label>{" "}
        <label>Evidencia <textarea name="evidence_note" minLength={4} maxLength={1000} rows={2} required/></label>{" "}
        <button type="submit" disabled={!accounts.length}>Registrar observación</button>
      </form>}
      {canWrite&&<form action="/api/crm" method="post">
        <h3>Registrar calificación del cliente (0–10)</h3>
        <HiddenOrg id={org}/><input type="hidden" name="action" value="record_feedback"/>
        <label>Cuenta <AccountSelect accounts={accounts}/></label>{" "}
        <label>Calificación <input type="number" name="nps_rating" min={0} max={10} step={1} required/></label>{" "}
        <label>Procedencia <select name="source"><option value="customer_reported">Reportada por cliente</option><option value="csm_recorded">Registrada por CSM</option></select></label>{" "}
        <label>Fecha observada <input type="date" name="observed_on" max={today} defaultValue={today} required/></label>{" "}
        <label>Contexto <textarea name="evidence_note" minLength={4} maxLength={1000} rows={2} required/></label>{" "}
        <button type="submit" disabled={!accounts.length}>Registrar feedback</button>
      </form>}
    </section>

    <section className="card">
      <h2>Contactos comerciales</h2>
      {contacts.length?<ul>{contacts.map(c=><li key={c.id}>{c.full_name} · {accountName(c.account_id)}
        {c.job_title&&<> · {c.job_title}</>}{c.email&&<> · {c.email}</>}</li>)}</ul>:<p>Sin contactos.</p>}
      {canWrite&&<form action="/api/crm" method="post">
        <h3>Registrar contacto</h3><HiddenOrg id={org}/><input type="hidden" name="action" value="create_contact"/>
        <label>Cuenta <AccountSelect accounts={accounts}/></label>{" "}
        <label>Nombre <input name="full_name" minLength={2} maxLength={160} required/></label>{" "}
        <label>Correo <input name="email" type="email" maxLength={200}/></label>{" "}
        <label>Puesto <input name="job_title" maxLength={120}/></label>{" "}
        <button disabled={!accounts.length} type="submit">Agregar contacto</button>
      </form>}
    </section>

    <section className="card">
      <h2>Pipeline de oportunidades</h2>
      {stages.map(({stage,items})=><section key={stage}>
        <h3>{LABELS[stage]} ({items.length})</h3>
        {items.length?<ul>{items.map(o=><li key={o.id}><strong>{o.title}</strong> · {accountName(o.account_id)} · {money(o.amount_cents,o.currency)}
          {o.close_on&&<> · cierre {o.close_on}</>} · {LABELS[o.opportunity_type]??o.opportunity_type}
          {canWrite&&<form method="post" action="/api/crm" style={{display:"inline-block",marginLeft:12}}>
            <HiddenOrg id={org}/><input name="action" type="hidden" value="move_opportunity"/>
            <input type="hidden" name="id" value={o.id}/>
            <label>Mover a <select name="stage" defaultValue={o.stage}>{CRM_STAGES.map(s=><option key={s} value={s}>{LABELS[s]}</option>)}</select></label>{" "}
            <button type="submit">Guardar etapa</button>
          </form>}</li>)}</ul>:<p>Sin oportunidades en esta etapa.</p>}
      </section>)}
      {canWrite&&<form method="post" action="/api/crm">
        <h3>Registrar oportunidad</h3><HiddenOrg id={org}/><input type="hidden" name="action" value="create_opportunity"/>
        <label>Cuenta <AccountSelect accounts={accounts}/></label>{" "}
        <label>Nombre <input name="title" minLength={2} maxLength={160} required/></label>{" "}
        <label>Monto <input name="amount" type="number" min={0} max={999999999} step="0.01" defaultValue="0" required/></label>{" "}
        <label>Moneda <select name="currency"><option value="MXN">MXN</option><option value="USD">USD</option></select></label>{" "}
        <label>Tipo <select name="opportunity_type">{CRM_OPPORTUNITY_TYPES.map(t=><option key={t} value={t}>{LABELS[t]}</option>)}</select></label>{" "}
        <label>Cierre estimado <input name="close_on" type="date"/></label>{" "}
        <button type="submit" disabled={!accounts.length}>Agregar oportunidad</button>
      </form>}
    </section>

    <section className="card">
      <h2>Customer Success · planes de éxito</h2>
      {successPlans.length?<ul>{successPlans.map(p=><li key={p.id}><strong>{p.title}</strong> · {accountName(p.account_id)} · {LABELS[p.status]??p.status} · {p.progress_percent}%
        {p.target_on&&<> · meta {p.target_on}</>}
        <p>{p.objective}</p>
        {canWrite&&<form action="/api/crm" method="post">
          <HiddenOrg id={org}/><input type="hidden" name="action" value="set_success_plan_progress"/><input type="hidden" name="id" value={p.id}/>
          <label>Estado <select name="status" defaultValue={p.status}>{CRM_PLAN_STATES.map(x=><option key={x} value={x}>{LABELS[x]}</option>)}</select></label>{" "}
          <label>Avance (%) <input type="number" name="progress_percent" min={0} max={100} step={1} defaultValue={p.progress_percent} required/></label>{" "}
          <button type="submit">Guardar plan</button>
        </form>}
      </li>)}</ul>:<p>Aún no hay planes de éxito.</p>}
      {canWrite&&<form action="/api/crm" method="post">
        <h3>Crear plan de éxito</h3><HiddenOrg id={org}/><input type="hidden" name="action" value="create_success_plan"/>
        <label>Cuenta <AccountSelect accounts={accounts}/></label>{" "}
        <label>Nombre <input name="title" minLength={2} maxLength={160} required/></label>{" "}
        <label>Objetivo <textarea name="objective" minLength={2} maxLength={1200} required rows={2}/></label>{" "}
        <label>Fecha meta <input type="date" name="target_on"/></label>{" "}
        <button type="submit" disabled={!accounts.length}>Crear plan</button>
      </form>}
    </section>

    <section className="card">
      <h2>Onboarding · hitos por cliente</h2>
      {accounts.length?<ul>{accounts.map(a=>{
        const companyMilestones=milestones.filter(m=>m.account_id===a.id);
        // Progress comes from all milestones in the tenant-scoped SQL view,
        // not the 100-record subset currently visible on this page.
        const totals=onboardingSummary.find(x=>x.account_id===a.id);
        const progress=totals && totals.milestone_count>0
          ? Math.round(100*totals.completed_count/totals.milestone_count) : null;
        return <li key={a.id}><strong>{a.name}</strong> · {progress===null?"Sin hitos":progress+"% completado"}
          {companyMilestones.length?<ul>{companyMilestones.map(m=><li key={m.id}>{LABELS[m.milestone_code]??m.milestone_code} · {LABELS[m.status]??m.status}
            {m.due_on&&<> · fecha objetivo {m.due_on}</>}
            {canWrite&&<form action="/api/crm" method="post" style={{display:"inline-block",marginLeft:8}}>
              <HiddenOrg id={org}/><input type="hidden" name="action" value="set_milestone_status"/><input type="hidden" name="id" value={m.id}/>
              <label>Estado <select name="status" defaultValue={m.status}>{CRM_MILESTONE_STATES.map(x=><option key={x} value={x}>{LABELS[x]}</option>)}</select></label>{" "}
              <button type="submit">Guardar hito</button>
            </form>}
          </li>)}</ul>:null}
        </li>;
      })}</ul>:<p>Registra una cuenta para iniciar el onboarding.</p>}
      {canWrite&&<form action="/api/crm" method="post">
        <h3>Agregar hito de onboarding</h3><HiddenOrg id={org}/><input type="hidden" name="action" value="create_milestone"/>
        <label>Cuenta <AccountSelect accounts={accounts}/></label>{" "}
        <label>Hito <select name="milestone_code">{CRM_MILESTONE_CODES.map(x=><option key={x} value={x}>{LABELS[x]}</option>)}</select></label>{" "}
        <label>Fecha objetivo <input name="due_on" type="date"/></label>{" "}
        <label>Notas <textarea name="notes" rows={2} maxLength={2000}/></label>{" "}
        <button type="submit" disabled={!accounts.length}>Agregar hito</button>
      </form>}
    </section>

    <section className="card">
      <h2>Tareas y seguimientos</h2>
      {tasks.length?<ul>{tasks.map(t=><li key={t.id}><strong>{t.title}</strong> · {accountName(t.account_id)} · {LABELS[t.state]??t.state}
        {t.due_on&&<> · vence {t.due_on}</>}
        {canWrite&&<form action="/api/crm" method="post" style={{display:"inline-block",marginLeft:12}}>
          <HiddenOrg id={org}/><input type="hidden" name="action" value="set_task_state"/>
          <input type="hidden" name="id" value={t.id}/><input type="hidden" name="state" value={t.state==="done"?"open":"done"}/>
          <button type="submit">{t.state==="done"?"Reabrir":"Completar"}</button>
        </form>}</li>)}</ul>:<p>No hay tareas.</p>}
      {canWrite&&<form action="/api/crm" method="post">
        <h3>Nueva tarea</h3><HiddenOrg id={org}/><input type="hidden" name="action" value="create_task"/>
        <label>Cuenta <AccountSelect accounts={accounts}/></label>{" "}
        <label>Título <input name="title" minLength={2} maxLength={200} required/></label>{" "}
        <label>Fecha límite <input name="due_on" type="date"/></label>{" "}
        <button type="submit" disabled={!accounts.length}>Crear tarea</button>
      </form>}
    </section>

    <section className="card">
      <h2>Historial de interacciones</h2>
      {activities.length?<ul>{activities.map(a=><li key={a.id}>{new Date(a.occurred_at).toLocaleDateString("es-MX",{timeZone:"UTC"})} · {LABELS[a.kind]??a.kind} · {accountName(a.account_id)} · {a.summary}</li>)}</ul>:<p>Aún no hay interacciones registradas.</p>}
      {canWrite&&<form action="/api/crm" method="post">
        <h3>Registrar interacción</h3><HiddenOrg id={org}/><input type="hidden" name="action" value="log_activity"/>
        <label>Cuenta <AccountSelect accounts={accounts}/></label>{" "}
        <label>Tipo <select name="kind"><option value="call">Llamada</option><option value="meeting">Reunión</option><option value="email">Correo</option><option value="note">Nota</option></select></label>{" "}
        <label>Resumen <textarea name="summary" minLength={2} maxLength={2000} required rows={2}/></label>{" "}
        <button type="submit" disabled={!accounts.length}>Guardar interacción</button>
      </form>}
    </section>

    <section className="card">
      <h2>Reportes descargables</h2>
      <p>Exportación por empresa de hasta 500 registros por archivo, ordenados por fecha de creación. Para registros anteriores, utiliza la siguiente página. Los importes se exportan en centavos y su moneda sin conversiones implícitas.</p>
      <form method="get" action="/api/crm/report">
        <HiddenOrg id={org}/>
        <label>Reporte <select name="report" defaultValue="accounts">
          <option value="accounts">Cuentas</option><option value="leads">Leads</option>
          <option value="contacts">Contactos</option><option value="opportunities">Oportunidades</option>
          <option value="tasks">Tareas</option><option value="success_plans">Planes de éxito</option>
          <option value="milestones">Onboarding</option><option value="activities">Interacciones</option>
          <option value="audit">Auditoría (sin actores ni detalles de cambios)</option>
        </select></label>{" "}
        <label>Página <input type="number" name="page" min={0} max={9999} step={1} defaultValue={0} required/></label>{" "}
        <button type="submit">Descargar CSV</button>
      </form>
    </section>

    <section className="card">
      <h2>Auditoría CRM (20 eventos recientes)</h2>
      <p><Link href={"/crm/audit?organization_id="+encodeURIComponent(org)}>Consultar el historial completo por entidad y tipo de evento</Link></p>
      {audit.length?<ul>{audit.map(a=><li key={a.id}>{new Date(a.occurred_at).toLocaleString("es-MX")} · {a.entity_type} · {a.event_type}
        {Object.entries(a.changes??{}).length>0&&<ul>{Object.entries(a.changes).map(([field,change])=><li key={field}>{field}: {String(change.before??"—")} → {String(change.after??"—")}</li>)}</ul>}
      </li>)}</ul>:<p>Sin movimientos aún.</p>}
    </section>
  </main>;
}

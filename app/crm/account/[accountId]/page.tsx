import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { workspaceUser } from "../../../../lib/workspace-server";
import { workspaceEnabled, isUuid } from "../../../../lib/workspace-sandbox";
import { crmCanRead, crmAccountAlerts } from "../../../../lib/crm/domain";
import { crmHealthScore } from "../../../../lib/crm/health";
import { crmFormatCents } from "../../../../lib/crm/forecast";

export const dynamic = "force-dynamic";
const LIMIT = 50;

export default async function CRMAccountPage({
  params,searchParams,
}: {
  params:Promise<{accountId:string}>;
  searchParams:Promise<{organization_id?:string}>;
}) {
  if (!workspaceEnabled()) notFound();
  const session=await workspaceUser();
  if (!session) redirect("/login");
  if (!session.user.email_confirmed_at) redirect("/dashboard");

  const [route,query]=await Promise.all([params,searchParams]);
  if(!isUuid(route.accountId)||!isUuid(query.organization_id)) notFound();
  const accountId=route.accountId;
  const org=query.organization_id;
  const db=session.supabase;
  const [member,organization]=await Promise.all([
    db.from("organization_memberships").select("role")
      .eq("organization_id",org).eq("user_id",session.user.id).eq("active",true).maybeSingle(),
    db.from("organizations").select("name").eq("id",org).eq("active",true).maybeSingle(),
  ]);
  if(member.error||organization.error) return <main className="wrap"><h1>Cuenta CRM</h1><p role="alert">No se pudo verificar el acceso a la empresa.</p></main>;
  if(!member.data||!organization.data||!crmCanRead(member.data.role)) notFound();

  // A missing account intentionally has the same response as an unknown ID.
  const {data:account,error:accountError}=await db.from("crm_accounts")
    .select("id,name,segment,lifecycle,renewal_on,created_at")
    .eq("organization_id",org).eq("id",accountId).maybeSingle();
  if(accountError) return <main className="wrap"><h1>Cuenta CRM</h1><p role="alert">La cuenta no está disponible.</p></main>;
  if(!account) notFound();

  const [contactsResult,oppsResult,tasksResult,plansResult,activitiesResult,milestonesResult,signalResult,evidenceResult,summaryResult]=await Promise.all([
    db.from("crm_contacts").select("id,full_name,job_title,email")
      .eq("organization_id",org).eq("account_id",accountId)
      .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(LIMIT),
    db.from("crm_opportunities").select("id,title,stage,opportunity_type,amount_cents,currency,close_on")
      .eq("organization_id",org).eq("account_id",accountId)
      .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(LIMIT),
    db.from("crm_tasks").select("id,title,state,due_on")
      .eq("organization_id",org).eq("account_id",accountId)
      .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(LIMIT),
    db.from("crm_success_plans").select("id,title,objective,status,progress_percent")
      .eq("organization_id",org).eq("account_id",accountId)
      .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(LIMIT),
    db.from("crm_activities").select("id,kind,summary,occurred_at")
      .eq("organization_id",org).eq("account_id",accountId)
      .order("occurred_at",{ascending:false}).order("id",{ascending:false}).limit(LIMIT),
    db.from("crm_onboarding_milestones").select("id,milestone_code,status,due_on")
      .eq("organization_id",org).eq("account_id",accountId)
      .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(LIMIT),
    db.from("crm_account_signals").select("last_interaction_at,overdue_open_tasks,has_active_renewal_opportunity,renewal_on")
      .eq("organization_id",org).eq("account_id",accountId).maybeSingle(),
    db.from("crm_account_evidence").select("adoption_percent,adoption_observed_on,nps_rating,feedback_observed_on")
      .eq("organization_id",org).eq("account_id",accountId).maybeSingle(),
    db.from("crm_onboarding_summary").select("milestone_count,completed_count")
      .eq("organization_id",org).eq("account_id",accountId).maybeSingle(),
  ]);
  if([contactsResult,oppsResult,tasksResult,plansResult,activitiesResult,milestonesResult,signalResult,evidenceResult,summaryResult].some(x=>x.error))
    return <main className="wrap"><h1>Cuenta CRM</h1><p role="alert">No se pudo recuperar la información de esta cuenta.</p></main>;

  const contacts=contactsResult.data??[];
  const opportunities=oppsResult.data??[];
  const tasks=tasksResult.data??[];
  const plans=plansResult.data??[];
  const activities=activitiesResult.data??[];
  const milestones=milestonesResult.data??[];
  const signal=signalResult.data;
  const evidence=evidenceResult.data;
  const summary=summaryResult.data;
  const today=new Date().toISOString().slice(0,10);
  const health=crmHealthScore({
    overdueOpenTasks:Number(signal?.overdue_open_tasks??0),
    hasActiveRenewalOpportunity:signal?.has_active_renewal_opportunity??false,
    lastInteractionAt:signal?.last_interaction_at,
    renewalOn:signal?.renewal_on,
    adoptionPercent:evidence?.adoption_percent,
    adoptionObservedOn:evidence?.adoption_observed_on,
    feedbackRating:evidence?.nps_rating,
    feedbackObservedOn:evidence?.feedback_observed_on,
    completedMilestones:summary?.completed_count,
    totalMilestones:summary?.milestone_count,
  },today);
  const alerts=signal?crmAccountAlerts({
    renewalOn:signal.renewal_on,
    lastInteractionAt:signal.last_interaction_at,
    overdueOpenTasks:Number(signal.overdue_open_tasks),
    hasActiveRenewalOpportunity:signal.has_active_renewal_opportunity,
  },today):[];

  return <main className="wrap">
    <header>
      <h1>Cuenta · {account.name}</h1>
      <p>{organization.data.name} · {account.lifecycle}{account.segment&&<> · {account.segment}</>}
        {account.renewal_on&&<> · Renovación: {account.renewal_on}</>}</p>
      <p><Link href={"/crm?organization_id="+encodeURIComponent(org)}>Volver al CRM</Link></p>
      <p><small>Ficha de consulta. Cada sección muestra hasta {LIMIT} registros recientes de esta cuenta; no es un reporte completo.</small></p>
    </header>
    <section className="card">
      <h2>Salud del cliente</h2>
      <p>{health.score===null?"Sin evidencia suficiente":health.score+"/100"} · Cobertura {health.coveragePercent}%</p>
      {alerts.length>0&&<p>Alertas: {alerts.join(", ")}</p>}
      <ul>{health.components.map(c=><li key={c.name}>{c.name}: {c.score===null?"Sin dato":c.score+"/100"} · {c.note}</li>)}</ul>
    </section>
    <section className="card">
      <h2>Contactos ({contacts.length})</h2>
      {contacts.length?<ul>{contacts.map(c=><li key={c.id}>
        {c.full_name}{c.job_title&&<> · {c.job_title}</>}{c.email&&<> · {c.email}</>}
      </li>)}</ul>:<p>Sin contactos registrados.</p>}
    </section>
    <section className="card">
      <h2>Oportunidades ({opportunities.length})</h2>
      {opportunities.length?<ul>{opportunities.map(o=><li key={o.id}>
        {o.title} · {o.stage} · {o.opportunity_type} · {crmFormatCents(String(o.amount_cents),o.currency==="USD"?"USD":"MXN")}
        {o.close_on&&<> · Cierre: {o.close_on}</>}
      </li>)}</ul>:<p>Sin oportunidades.</p>}
    </section>
    <section className="card">
      <h2>Tareas ({tasks.length})</h2>
      {tasks.length?<ul>{tasks.map(t=><li key={t.id}>{t.title} · {t.state}{t.due_on&&<> · {t.due_on}</>}</li>)}</ul>:<p>Sin tareas.</p>}
    </section>
    <section className="card">
      <h2>Customer Success ({plans.length})</h2>
      {plans.length?<ul>{plans.map(p=><li key={p.id}>{p.title} · {p.status} · {p.progress_percent}% · {p.objective}</li>)}</ul>:<p>Sin planes de éxito.</p>}
    </section>
    <section className="card">
      <h2>Onboarding</h2>
      {summary&&summary.milestone_count>0&&<p>{summary.completed_count} de {summary.milestone_count} hitos completados.</p>}
      {milestones.length?<ul>{milestones.map(m=><li key={m.id}>{m.milestone_code} · {m.status}{m.due_on&&<> · {m.due_on}</>}</li>)}</ul>:<p>Sin hitos.</p>}
    </section>
    <section className="card">
      <h2>Últimas interacciones ({activities.length})</h2>
      {activities.length?<ul>{activities.map(a=><li key={a.id}>{a.kind} · {a.occurred_at} · {a.summary}</li>)}</ul>:<p>Sin interacciones.</p>}
    </section>
  </main>;
}

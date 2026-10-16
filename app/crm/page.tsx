import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { workspaceUser } from "../../lib/workspace-server";
import { isUuid, workspaceEnabled } from "../../lib/workspace-sandbox";
import { CRM_STAGES, CRM_LIFECYCLES } from "../../lib/crm/domain";

type Account = { id:string; name:string; segment:string|null; lifecycle:string; renewal_on:string|null };
type Contact = { id:string; account_id:string; full_name:string; email:string|null; job_title:string|null };
type Opportunity = { id:string; account_id:string; title:string; stage:string; amount_cents:number|string; currency:string; close_on:string|null };
type Task = { id:string; account_id:string; title:string; state:string; due_on:string|null };
type Activity = { id:string; account_id:string; kind:string; summary:string; occurred_at:string };
type Audit = { id:number; entity_type:string; event_type:string; occurred_at:string };

const LABELS: Record<string,string> = {
  prospect:"Prospecto",onboarding:"En onboarding",customer:"Cliente",inactive:"Inactiva",
  qualification:"Calificación",discovery:"Descubrimiento",proposal:"Propuesta",
  negotiation:"Negociación",won:"Ganada",lost:"Perdida",
  open:"Abierta",done:"Completada",call:"Llamada",meeting:"Reunión",email:"Correo",note:"Nota",
};

const money = (cents:number|string,currency:string) =>
  new Intl.NumberFormat("es-MX",{style:"currency",currency:currency==="USD"?"USD":"MXN"})
    .format(Number(cents)/100);

function HiddenOrg({id}:{id:string}) { return <input type="hidden" name="organization_id" value={id}/>; }
function AccountSelect({accounts}:{accounts:Account[]}) {
  return <select name="account_id" required defaultValue=""><option value="" disabled>Selecciona una cuenta</option>
    {accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>;
}

export const dynamic = "force-dynamic";

export default async function CRMPage({
  searchParams,
}: {searchParams:Promise<{organization_id?:string;result?:string}>}) {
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
  const org = isUuid(params.organization_id) && orgs.some(x=>x.id===params.organization_id)
    ? params.organization_id : orgs[0].id;
  const company = orgs.find(x=>x.id===org)!;
  const membership = allowed.find(x=>x.organization_id===org);
  const canWrite = membership ? ["owner","admin","manager"].includes(membership.role) : false;
  const [accountsResult,contactsResult,oppsResult,tasksResult,activitiesResult,auditResult] = await Promise.all([
    db.from("crm_accounts").select("id,name,segment,lifecycle,renewal_on").eq("organization_id",org).order("created_at",{ascending:false}).limit(100),
    db.from("crm_contacts").select("id,account_id,full_name,email,job_title").eq("organization_id",org).order("created_at",{ascending:false}).limit(100),
    db.from("crm_opportunities").select("id,account_id,title,stage,amount_cents,currency,close_on").eq("organization_id",org).order("created_at",{ascending:false}).limit(100),
    db.from("crm_tasks").select("id,account_id,title,state,due_on").eq("organization_id",org).order("created_at",{ascending:false}).limit(100),
    db.from("crm_activities").select("id,account_id,kind,summary,occurred_at").eq("organization_id",org).order("occurred_at",{ascending:false}).limit(100),
    db.from("crm_audit").select("id,entity_type,event_type,occurred_at").eq("organization_id",org).order("occurred_at",{ascending:false}).limit(20),
  ]);
  if ([accountsResult,contactsResult,oppsResult,tasksResult,activitiesResult,auditResult].some(r=>r.error)) {
    return <main className="wrap"><h1>CRM empresarial</h1><p role="alert">El CRM no está disponible en esta base de datos. Falta aplicar o validar la migración CRM aislada.</p><Link href="/dashboard">Volver</Link></main>;
  }
  const accounts = (accountsResult.data ?? []) as Account[];
  const contacts = (contactsResult.data ?? []) as Contact[];
  const opportunities = (oppsResult.data ?? []) as Opportunity[];
  const tasks = (tasksResult.data ?? []) as Task[];
  const activities = (activitiesResult.data ?? []) as Activity[];
  const audit = (auditResult.data ?? []) as Audit[];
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
      <p><small>Vista de trabajo: se muestran hasta 100 registros recientes por sección; los indicadores son de esta muestra, no de toda la cartera.</small></p>
    </header>

    <section className="card" aria-label="Indicadores del CRM">
      <h2>Indicadores de la muestra</h2>
      <p>{accounts.length} cuentas · {contacts.length} contactos · {opportunities.length} oportunidades · {tasks.filter(t=>t.state==="open").length} tareas abiertas · {tasks.filter(t=>t.state==="open"&&t.due_on&&t.due_on<today).length} vencidas</p>
      <p>Oportunidades ganadas: {opportunities.filter(o=>o.stage==="won").length}. Oportunidades perdidas: {opportunities.filter(o=>o.stage==="lost").length}.</p>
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
          {o.close_on&&<> · cierre {o.close_on}</>}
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
        <label>Cierre estimado <input name="close_on" type="date"/></label>{" "}
        <button type="submit" disabled={!accounts.length}>Agregar oportunidad</button>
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
      <h2>Auditoría CRM (20 eventos recientes)</h2>
      {audit.length?<ul>{audit.map(a=><li key={a.id}>{new Date(a.occurred_at).toLocaleString("es-MX")} · {a.entity_type} · {a.event_type}</li>)}</ul>:<p>Sin movimientos aún.</p>}
    </section>
  </main>;
}

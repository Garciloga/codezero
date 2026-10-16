import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { workspaceUser } from "../../../lib/workspace-server";
import { isUuid, workspaceEnabled } from "../../../lib/workspace-sandbox";
import { crmCanRead, CrmValidationError } from "../../../lib/crm/domain";
import { crmSearchTerm, crmSearchPattern, crmSearchPage, crmSearchHref, crmLifecycleFilter, crmLeadStatusFilter, CRM_SEARCH_LIFECYCLES, CRM_SEARCH_LEAD_STATUSES } from "../../../lib/crm/search";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 50;

type SearchAccount = {
  id: string; name: string; lifecycle: string; segment: string | null;
};
type SearchLead = {
  id: string; company_name: string; contact_name: string; status: string;
};

export default async function CRMSearchPage({
  searchParams,
}: {
  searchParams: Promise<{organization_id?:string; q?:string; page?:string; lifecycle?:string; lead_status?:string}>;
}) {
  if (!workspaceEnabled()) notFound();
  const session = await workspaceUser();
  if (!session) redirect("/login");
  if (!session.user.email_confirmed_at) redirect("/dashboard");

  const params = await searchParams;
  if (!isUuid(params.organization_id)) notFound();
  const org = params.organization_id;

  const [membership, company] = await Promise.all([
    session.supabase.from("organization_memberships").select("role")
      .eq("organization_id",org).eq("user_id",session.user.id).eq("active",true).maybeSingle(),
    session.supabase.from("organizations").select("name")
      .eq("id",org).eq("active",true).maybeSingle(),
  ]);
  if (membership.error || company.error) {
    return <main className="wrap"><h1>Búsqueda CRM</h1><p role="alert">No se pudo verificar la organización.</p></main>;
  }
  if (!membership.data || !company.data || !crmCanRead(membership.data.role)) notFound();

  let term: string | null = null;
  let page = 0;
  let lifecycle = crmLifecycleFilter(undefined);
  let leadStatus = crmLeadStatusFilter(undefined);
  let validationError: string | null = null;
  try {
    lifecycle = crmLifecycleFilter(params.lifecycle);
    leadStatus = crmLeadStatusFilter(params.lead_status);
    if (params.q !== undefined && params.q !== "") {
      term = crmSearchTerm(params.q);
      page = crmSearchPage(params.page);
    }
  } catch (error) {
    validationError = error instanceof CrmValidationError ? error.message : "Búsqueda inválida";
  }

  let accounts: SearchAccount[] = [];
  let leads: SearchLead[] = [];
  let hasNextPage = false;
  let queryFailed = false;

  if (term && !validationError) {
    const pattern = crmSearchPattern(term);
    const offset = page * PAGE_SIZE;
    const accountQuery = session.supabase.from("crm_accounts")
      .select("id,name,segment,lifecycle").eq("organization_id",org).ilike("name",pattern);
    const leadQuery = session.supabase.from("crm_leads")
      .select("id,company_name,contact_name,status").eq("organization_id",org).ilike("company_name",pattern);
    // Never interpolate filters into raw SQL: only exact validated enum values.
    if (lifecycle !== "all") accountQuery.eq("lifecycle",lifecycle);
    if (leadStatus !== "all") leadQuery.eq("status",leadStatus);
    const [accountsResult, leadsResult] = await Promise.all([
      accountQuery.order("name",{ascending:true}).order("id",{ascending:true})
        .range(offset,offset+PAGE_SIZE),
      leadQuery.order("company_name",{ascending:true}).order("id",{ascending:true})
        .range(offset,offset+PAGE_SIZE),
    ]);
    if (accountsResult.error || leadsResult.error) {
      queryFailed = true;
    } else {
      const allAccounts = (accountsResult.data ?? []) as SearchAccount[];
      const allLeads = (leadsResult.data ?? []) as SearchLead[];
      hasNextPage = page < 9999 && (allAccounts.length > PAGE_SIZE || allLeads.length > PAGE_SIZE);
      accounts = allAccounts.slice(0,PAGE_SIZE);
      leads = allLeads.slice(0,PAGE_SIZE);
    }
  }

  return <main className="wrap">
    <header>
      <h1>Búsqueda CRM · <span translate="no">{company.data.name}</span></h1>
      <p>Encuentra cuentas y leads de esta empresa, incluso si no aparecen en los últimos 100 registros del panel.</p>
      <p><Link href={"/crm?organization_id="+encodeURIComponent(org)}>Volver al CRM</Link></p>
    </header>

    <section className="card">
      <h2>Buscar por nombre de empresa</h2>
      <form action="/crm/search" method="get">
        <input type="hidden" name="organization_id" value={org}/>
        <label>Nombre de empresa <input type="search" name="q" defaultValue={term??""}
          minLength={2} maxLength={80} required/></label>{" "}
        <label>Ciclo de cuenta <select name="lifecycle" defaultValue={lifecycle}>
          {CRM_SEARCH_LIFECYCLES.map(x=><option key={x} value={x}>{x==="all"?"Todos":x}</option>)}
        </select></label>{" "}
        <label>Estado de lead <select name="lead_status" defaultValue={leadStatus}>
          {CRM_SEARCH_LEAD_STATUSES.map(x=><option key={x} value={x}>{x==="all"?"Todos":x}</option>)}
        </select></label>{" "}
        <button type="submit">Buscar</button>
      </form>
      <p><small>Resultados limitados a 50 por sección y página. La búsqueda no altera los datos ni las preferencias.</small></p>
      {validationError&&<p role="alert">{validationError}</p>}
      {queryFailed&&<p role="alert">No se pudieron consultar los resultados de esta empresa.</p>}
    </section>

    {term&&!validationError&&!queryFailed&&<>
      <section className="card">
        <h2>Cuentas ({accounts.length} en esta página)</h2>
        {accounts.length?<ul>{accounts.map(a=><li key={a.id}>
          <Link href={"/crm/account/"+encodeURIComponent(a.id)+"?organization_id="+encodeURIComponent(org)}><strong>{a.name}</strong></Link> · {a.lifecycle}{a.segment&&<> · {a.segment}</>}
        </li>)}</ul>:<p>No hay cuentas que coincidan en esta página.</p>}
      </section>
      <section className="card">
        <h2>Leads ({leads.length} en esta página)</h2>
        {leads.length?<ul>{leads.map(l=><li key={l.id}>
          <Link href={"/crm/lead/"+encodeURIComponent(l.id)+"?organization_id="+encodeURIComponent(org)}><strong>{l.company_name}</strong></Link> · {l.contact_name} · {l.status}
        </li>)}</ul>:<p>No hay leads que coincidan en esta página.</p>}
      </section>
      <nav aria-label="Páginas de búsqueda">
        {page>0&&<Link href={crmSearchHref(org,term,page-1,lifecycle,leadStatus)} style={{marginRight:16}}>Anterior</Link>}
        {hasNextPage&&<Link href={crmSearchHref(org,term,page+1,lifecycle,leadStatus)}>Siguiente</Link>}
      </nav>
    </>}
  </main>;
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { workspaceUser } from "../../../lib/workspace-server";
import { workspaceEnabled, isUuid } from "../../../lib/workspace-sandbox";
import { crmCanRead, CrmValidationError } from "../../../lib/crm/domain";
import { crmFormatCents } from "../../../lib/crm/forecast";
import {
  crmPipelineFilters,crmPipelineHref,
  CRM_PIPELINE_STAGES,CRM_PIPELINE_CURRENCIES,CRM_PIPELINE_TYPES,
} from "../../../lib/crm/pipeline-filters";

export const dynamic = "force-dynamic";
const PAGE_SIZE=50;

export default async function CRMPipelinePage({
  searchParams,
}:{
  searchParams:Promise<{organization_id?:string;stage?:string;type?:string;currency?:string;page?:string}>;
}) {
  if(!workspaceEnabled())notFound();
  const session=await workspaceUser();
  if(!session)redirect("/login");
  if(!session.user.email_confirmed_at)redirect("/dashboard");
  const params=await searchParams;
  if(!isUuid(params.organization_id))notFound();
  const org=params.organization_id;
  const db=session.supabase;
  const [membership,company]=await Promise.all([
    db.from("organization_memberships").select("role")
      .eq("organization_id",org).eq("user_id",session.user.id).eq("active",true).maybeSingle(),
    db.from("organizations").select("name").eq("id",org).eq("active",true).maybeSingle(),
  ]);
  if(membership.error||company.error)
    return <main className="wrap"><h1>Pipeline CRM</h1><p role="alert">No se pudo verificar el acceso.</p></main>;
  if(!membership.data||!company.data||!crmCanRead(membership.data.role))notFound();

  let filters:ReturnType<typeof crmPipelineFilters>;
  try {
    filters=crmPipelineFilters(params);
  } catch(error) {
    const message=error instanceof CrmValidationError?error.message:"Filtro de pipeline inválido";
    return <main className="wrap"><h1>Pipeline CRM</h1><p role="alert">{message}</p>
      <Link href={"/crm?organization_id="+encodeURIComponent(org)}>Volver al CRM</Link>
    </main>;
  }

  const offset=filters.page*PAGE_SIZE;
  const query=db.from("crm_opportunities")
    .select("id,account_id,title,stage,opportunity_type,amount_cents,currency,close_on")
    .eq("organization_id",org);
  if(filters.stage!=="all")query.eq("stage",filters.stage);
  if(filters.type!=="all")query.eq("opportunity_type",filters.type);
  if(filters.currency!=="all")query.eq("currency",filters.currency);

  const result=await query.order("created_at",{ascending:false})
    .order("id",{ascending:false}).range(offset,offset+PAGE_SIZE);
  if(result.error)
    return <main className="wrap"><h1>Pipeline CRM</h1><p role="alert">No se pudo consultar el pipeline.</p></main>;
  const records=(result.data??[]).slice(0,PAGE_SIZE);
  const hasNext=filters.page<9999&&(result.data?.length??0)>PAGE_SIZE;
  const accountIds=[...new Set(records.map(o=>o.account_id))];
  const names=accountIds.length
    ? await db.from("crm_accounts").select("id,name")
      .eq("organization_id",org).in("id",accountIds).limit(PAGE_SIZE)
    : {data:[],error:null};
  if(names.error)
    return <main className="wrap"><h1>Pipeline CRM</h1><p role="alert">No se pudieron verificar los nombres de las cuentas.</p></main>;
  const accountNames=new Map((names.data??[]).map(a=>[a.id,a.name]));

  return <main className="wrap">
    <header>
      <h1>Pipeline · {company.data.name}</h1>
      <p><Link href={"/crm?organization_id="+encodeURIComponent(org)}>Volver al CRM</Link></p>
      <p><small>50 oportunidades por página; la selección y las fechas pertenecen únicamente a esta empresa. Los importes muestran su moneda original.</small></p>
    </header>
    <section className="card">
      <h2>Filtrar oportunidades</h2>
      <form method="get" action="/crm/pipeline">
        <input type="hidden" name="organization_id" value={org}/>
        <label>Etapa <select name="stage" defaultValue={filters.stage}>
          {CRM_PIPELINE_STAGES.map(x=><option key={x} value={x}>{x==="all"?"Todas":x}</option>)}
        </select></label>{" "}
        <label>Tipo <select name="type" defaultValue={filters.type}>
          {CRM_PIPELINE_TYPES.map(x=><option key={x} value={x}>{x==="all"?"Todos":x}</option>)}
        </select></label>{" "}
        <label>Moneda <select name="currency" defaultValue={filters.currency}>
          {CRM_PIPELINE_CURRENCIES.map(x=><option key={x} value={x}>{x==="all"?"Todas":x}</option>)}
        </select></label>{" "}
        <button type="submit">Aplicar filtros</button>
      </form>
    </section>
    <section className="card">
      <h2>Oportunidades ({records.length} en esta página)</h2>
      {records.length?<ul>{records.map(o=><li key={o.id}>
        <strong>{o.title}</strong> · {accountNames.get(o.account_id)??"Cuenta no disponible"}
        {" · "}{o.stage} · {o.opportunity_type} · {crmFormatCents(String(o.amount_cents),o.currency==="USD"?"USD":"MXN")}
        {o.close_on&&<> · Cierre previsto: {o.close_on}</>}
        {" · "}<Link href={"/crm/account/"+encodeURIComponent(o.account_id)+"?organization_id="+encodeURIComponent(org)}>Ver cuenta</Link>
      </li>)}</ul>:<p>No hay oportunidades que coincidan con estos filtros.</p>}
    </section>
    <nav aria-label="Paginación del pipeline">
      {filters.page>0&&<Link href={crmPipelineHref(org,{...filters,page:filters.page-1})} style={{marginRight:16}}>Anterior</Link>}
      {hasNext&&<Link href={crmPipelineHref(org,{...filters,page:filters.page+1})}>Siguiente</Link>}
    </nav>
  </main>;
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { workspaceUser } from "../../../lib/workspace-server";
import { isUuid, workspaceEnabled } from "../../../lib/workspace-sandbox";
import { crmCanRead, CrmValidationError } from "../../../lib/crm/domain";
import { crmAuditFilters, crmAuditHref, crmAuditExportHref, CRM_AUDIT_ENTITIES, CRM_AUDIT_EVENTS } from "../../../lib/crm/audit-filters";

export const dynamic="force-dynamic";
const PAGE_SIZE=50;

type AuditRow = {
  id:number; entity_id:string; entity_type:string; event_type:string;
  occurred_at:string; changes:Record<string,{before:unknown;after:unknown}> | null;
};

export default async function CRMAuditPage({
  searchParams,
}:{
  searchParams:Promise<{organization_id?:string;entity?:string;event?:string;page?:string}>;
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
    return <main className="wrap"><h1>Auditoría CRM</h1><p role="alert">No se pudo verificar el acceso.</p></main>;
  if(!membership.data||!company.data||!crmCanRead(membership.data.role))notFound();

  let filters:ReturnType<typeof crmAuditFilters>;
  try { filters=crmAuditFilters(params); }
  catch(error) {
    const message=error instanceof CrmValidationError?error.message:"Filtros de auditoría inválidos";
    return <main className="wrap"><h1>Auditoría CRM</h1><p role="alert">{message}</p>
      <Link href={"/crm?organization_id="+encodeURIComponent(org)}>Volver al CRM</Link>
    </main>;
  }

  const query=db.from("crm_audit")
    .select("id,entity_id,entity_type,event_type,occurred_at,changes")
    .eq("organization_id",org);
  if(filters.entity!=="all")query.eq("entity_type",filters.entity);
  if(filters.event!=="all")query.eq("event_type",filters.event);
  const offset=filters.page*PAGE_SIZE;
  const result=await query.order("occurred_at",{ascending:false}).order("id",{ascending:false})
    .range(offset,offset+PAGE_SIZE);
  if(result.error)
    return <main className="wrap"><h1>Auditoría CRM</h1><p role="alert">No se pudo recuperar la auditoría de esta empresa.</p></main>;

  const events=((result.data??[]) as AuditRow[]).slice(0,PAGE_SIZE);
  const hasNext=filters.page<9999 && (result.data?.length??0)>PAGE_SIZE;
  return <main className="wrap">
    <header>
      <h1>Auditoría CRM · {company.data.name}</h1>
      <p><Link href={"/crm?organization_id="+encodeURIComponent(org)}>Volver al CRM</Link></p>
      <p><small>Historial de esta empresa, hasta 50 eventos por página. Los cambios detallados se limitan a los campos comerciales permitidos; no se exportan correos ni notas privadas.</small></p>
    </header>
    <section className="card">
      <h2>Filtrar cambios</h2>
      <form method="get" action="/crm/audit">
        <input type="hidden" name="organization_id" value={org}/>
        <label>Entidad <select name="entity" defaultValue={filters.entity}>
          {CRM_AUDIT_ENTITIES.map(x=><option key={x} value={x}>{x==="all"?"Todas":x}</option>)}
        </select></label>{" "}
        <label>Evento <select name="event" defaultValue={filters.event}>
          {CRM_AUDIT_EVENTS.map(x=><option key={x} value={x}>{x==="all"?"Todos":x}</option>)}
        </select></label>{" "}
        <button type="submit">Aplicar filtros</button>
      </form>
      <p><Link href={crmAuditExportHref(org,filters)}>Descargar CSV: primeros 500 eventos con estos filtros</Link></p>
      <p><small>La pantalla muestra 50 eventos por página; cada archivo CSV contiene hasta 500 eventos. La descarga inicia en la primera página CSV y no incluye identidades de actores ni cambios detallados.</small></p>
    </section>
    <section className="card">
      <h2>Movimientos ({events.length} en esta página)</h2>
      {events.length?<ol start={filters.page*PAGE_SIZE+1}>
        {events.map(row=><li key={row.id}>
          <strong>{row.entity_type} · {row.event_type}</strong>
          {" · "}<time dateTime={row.occurred_at}>{new Date(row.occurred_at).toLocaleString("es-MX")}</time>
          {row.entity_type==="crm_accounts"&&<span>{" · "}
            <Link href={"/crm/account/"+encodeURIComponent(row.entity_id)+"?organization_id="+encodeURIComponent(org)}>Ver cuenta</Link>
          </span>}
          {row.entity_type==="crm_leads"&&<span>{" · "}
            <Link href={"/crm/lead/"+encodeURIComponent(row.entity_id)+"?organization_id="+encodeURIComponent(org)}>Ver lead</Link>
          </span>}
          {Object.entries(row.changes??{}).length>0&&<ul>
            {Object.entries(row.changes??{}).map(([field,change])=><li key={field}>
              {field}: {String(change.before??"—")} → {String(change.after??"—")}
            </li>)}
          </ul>}
        </li>)}
      </ol>:<p>Sin movimientos que coincidan con estos filtros.</p>}
    </section>
    <nav aria-label="Paginación de auditoría">
      {filters.page>0&&<Link href={crmAuditHref(org,{...filters,page:filters.page-1})} style={{marginRight:16}}>Anterior</Link>}
      {hasNext&&<Link href={crmAuditHref(org,{...filters,page:filters.page+1})}>Siguiente</Link>}
    </nav>
  </main>;
}

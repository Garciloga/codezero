import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { workspaceUser } from "../../../../lib/workspace-server";
import { workspaceEnabled, isUuid } from "../../../../lib/workspace-sandbox";
import { crmCanRead, crmCanWrite, CRM_LEAD_STATES } from "../../../../lib/crm/domain";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string,string> = {
  new:"Nuevo",qualified:"Calificado",disqualified:"Descartado",converted:"Convertido",
};

export default async function CRMLeadPage({
  params, searchParams,
}: {
  params: Promise<{leadId:string}>;
  searchParams: Promise<{organization_id?:string}>;
}) {
  if (!workspaceEnabled()) notFound();
  const session = await workspaceUser();
  if (!session) redirect("/login");
  if (!session.user.email_confirmed_at) redirect("/dashboard");

  const [route,query] = await Promise.all([params,searchParams]);
  if (!isUuid(route.leadId) || !isUuid(query.organization_id)) notFound();
  const org=query.organization_id;
  const leadId=route.leadId;
  const db=session.supabase;
  const [membership,company] = await Promise.all([
    db.from("organization_memberships").select("role")
      .eq("organization_id",org).eq("user_id",session.user.id).eq("active",true).maybeSingle(),
    db.from("organizations").select("name").eq("id",org).eq("active",true).maybeSingle(),
  ]);
  if (membership.error || company.error)
    return <main className="wrap"><h1>Lead CRM</h1><p role="alert">No se pudo verificar el acceso.</p></main>;
  if (!membership.data || !company.data || !crmCanRead(membership.data.role)) notFound();

  // All lead reads require the selected tenant; cross-tenant IDs return 404.
  const {data:lead,error} = await db.from("crm_leads")
    .select("id,company_name,contact_name,email,source,notes,status,converted_account_id,converted_at,created_at")
    .eq("organization_id",org).eq("id",leadId).maybeSingle();
  if (error)
    return <main className="wrap"><h1>Lead CRM</h1><p role="alert">No se pudo recuperar este lead.</p></main>;
  if (!lead) notFound();

  const canWrite=crmCanWrite(membership.data.role);
  const canConvert=canWrite && (lead.status==="new" || lead.status==="qualified");

  return <main className="wrap">
    <header>
      <h1>Lead · {lead.company_name}</h1>
      <p>{company.data.name} · {STATUS_LABELS[lead.status]??lead.status}</p>
      <p><Link href={"/crm?organization_id="+encodeURIComponent(org)}>Volver al CRM</Link></p>
    </header>
    <section className="card">
      <h2>Información del prospecto</h2>
      <p><strong>Contacto:</strong> {lead.contact_name}</p>
      {lead.email&&<p><strong>Correo:</strong> {lead.email}</p>}
      {lead.source&&<p><strong>Origen:</strong> {lead.source}</p>}
      {lead.notes&&<p><strong>Notas:</strong> {lead.notes}</p>}
      <p><small>Registrado: {new Date(lead.created_at).toLocaleDateString("es-MX",{timeZone:"UTC"})}</small></p>
      {lead.status==="converted"&&lead.converted_account_id&&<p>
        <Link href={"/crm/account/"+encodeURIComponent(lead.converted_account_id)+"?organization_id="+encodeURIComponent(org)}>
          Ver cuenta creada
        </Link>
      </p>}
    </section>
    {canWrite && lead.status!=="converted" && <section className="card">
      <h2>Gestionar lead</h2>
      <form method="post" action="/api/crm">
        <input type="hidden" name="organization_id" value={org}/>
        <input type="hidden" name="action" value="set_lead_status"/>
        <input type="hidden" name="id" value={lead.id}/>
        <label>Estado
          <select name="status" defaultValue={lead.status}>
            {CRM_LEAD_STATES.map(status=><option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>)}
          </select>
        </label>{" "}
        <button type="submit">Guardar estado</button>
      </form>
      {canConvert&&<form method="post" action="/api/crm">
        <input type="hidden" name="organization_id" value={org}/>
        <input type="hidden" name="action" value="convert_lead"/>
        <input type="hidden" name="id" value={lead.id}/>
        <button type="submit">Convertir a cuenta y contacto</button>
      </form>}
      <p><small>La conversión es transaccional y reutiliza la API existente del CRM. Los supervisores solo pueden consultar.</small></p>
    </section>}
  </main>;
}

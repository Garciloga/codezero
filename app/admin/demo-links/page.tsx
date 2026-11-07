import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getServerUser } from "../../../lib/supabase-server";
import { requireOwner, createAdminSupabase } from "../../../lib/admin";
import { clientDemoHref } from "../../../lib/client-demo-links";
import ClientDemoLinksManager from "../../components/client-demo-links-manager";

export const dynamic = "force-dynamic";

export default async function DemoLinksAdministration() {
  const { data: { user } } = await getServerUser();
  if (!user) redirect("/login");
  try { await requireOwner(user.id); } catch { notFound(); }
  const { data, error } = await createAdminSupabase()
    .from("client_demo_share_links")
    .select("id,label,created_at,expires_at,revoked_at,views")
    .order("created_at", { ascending: false }).limit(100);
  return <main className="wrap" style={{paddingBottom:60}}>
    <div className="nav"><div className="gx-heading">
      <p className="gx-eyebrow">ADMINISTRACIÓN · PROPIETARIO</p><h1>Enlaces temporales para clientes</h1>
      <p className="muted">Comparte un recorrido interactivo sin crear usuarios, conceder permisos ni activar cobros reales.</p>
    </div><Link className="btn secondary" href="/admin">Volver a administración</Link></div>
    {error ? <div role="alert" className="card">La base de datos todavía no tiene disponible el control de enlaces. Verifica la migración antes de usar este módulo.</div> :
    <ClientDemoLinksManager initialLinks={(data??[]).map(row=>({...row,href:clientDemoHref(row.id)}))}/>}
  </main>;
}

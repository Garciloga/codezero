import LocalizedServer from "../../components/localization/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminSupabase } from "../../../lib/admin";
import { asistenciaContext } from "../../../lib/time-tracking/page-context";
import { MultisitePolicyEditor, type PolicyRow } from "./policy-editor";
import s from "../asistencia.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Presencia multicentro", robots: { index: false, follow: false } };

export default async function PresenciaMulticentroPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const ctx = await asistenciaContext(empresa);
  if (!ctx?.isAdmin) notFound();
  const org = ctx.organizationId;
  const admin = createAdminSupabase();
  const [{ data: branches }, { data: settings }, { data: departments }, { data: employees }, { data: policies }, { data: history }] = await Promise.all([
    admin.from("tt_branches").select("id,name").eq("organization_id", org).eq("active", true).order("name"),
    admin.from("tt_presence_settings").select("branch_id,enabled").eq("organization_id", org),
    admin.from("tt_departments").select("id,name").eq("organization_id", org).order("name"),
    admin.from("tt_employees").select("id,display_name,employee_number").eq("organization_id", org).eq("active", true).order("display_name").limit(2000),
    admin.from("tt_presence_policies").select("scope,department_id,employee_id,mode,authorized_branch_ids,updated_at").eq("organization_id", org).order("scope").limit(500),
    admin.from("tt_presence_policy_history").select("id,scope,department_id,employee_id,action,mode,authorized_branch_ids,previous_mode,previous_branch_ids,changed_at").eq("organization_id", org).order("changed_at", { ascending: false }).limit(50),
  ]);
  const enabled = new Set((settings ?? []).filter(x => x.enabled).map(x => x.branch_id));
  return <LocalizedServer><main className={s.page}>
    <section className={s.hero}>
      <p className={s.eyebrow}>Asistencia · Configuración</p>
      <h1>Presencia multicentro</h1>
      <p className={s.lead}>Define en qué centros puede registrar su entrada cada persona y si debe comprobar presencia con GPS y QR. La política de la persona tiene prioridad sobre la de su departamento, y esta sobre la de la empresa. Sin ninguna política se usa la sucursal base de la ficha, como hasta ahora.</p>
      <p><Link className={s.btnGhost} href={`/asistencia/configuracion?empresa=${org}`}>← Configuración</Link></p>
    </section>
    <MultisitePolicyEditor organizationId={org}
      branches={(branches ?? []).map(b => ({ id: b.id, name: b.name, presenceEnabled: enabled.has(b.id) }))}
      departments={(departments ?? []).map(d => ({ id: d.id, name: d.name }))}
      employees={(employees ?? []).map(e => ({ id: e.id, name: `${e.display_name} (${e.employee_number})` }))}
      policies={(policies ?? []) as PolicyRow[]}
      history={(history ?? []) as (PolicyRow & { id: number; action: string; previous_mode: string | null; previous_branch_ids: string[] | null; changed_at: string })[]} />
  </main></LocalizedServer>;
}

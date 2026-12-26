import LocalizedServer from "../../components/localization/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminSupabase } from "../../../lib/admin";
import { asistenciaContext } from "../../../lib/time-tracking/page-context";
import { StaffWithoutEmailBoard } from "./board";
import s from "../asistencia.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Personal sin correo", robots: { index: false, follow: false } };

export default async function PersonalSinCorreoPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const ctx = await asistenciaContext(empresa);
  if (!ctx?.isAdmin) notFound();
  const org = ctx.organizationId;
  const admin = createAdminSupabase();
  const [{ data: staff }, { data: pins }, { data: members }, { data: linked }, { data: contract }, { data: used }, { data: unlinkedTotal }] = await Promise.all([
    admin.from("tt_employees").select("id,employee_number,display_name,active").eq("organization_id", org).is("user_id", null).order("display_name").limit(1000),
    admin.from("tt_employee_kiosk_pins").select("employee_id,locked_until,last_used_at").eq("organization_id", org),
    admin.from("organization_memberships").select("user_id,display_name").eq("organization_id", org).eq("active", true).order("display_name").limit(2000),
    admin.from("tt_employees").select("user_id").eq("organization_id", org).not("user_id", "is", null),
    admin.from("organization_contracts").select("seat_limit,valid_until,active").eq("organization_id", org).maybeSingle(),
    admin.rpc("company_seat_usage", { p_org: org }),
    admin.from("tt_employees").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("active", true).is("user_id", null),
  ]);
  const withRecord = new Set((linked ?? []).map(l => l.user_id));
  const pinBy = new Map((pins ?? []).map(p => [p.employee_id, p]));
  const activeContract = contract?.active && Date.parse(contract.valid_until) > Date.now() ? contract.seat_limit : null;
  const unlinkedCount = (unlinkedTotal as unknown as { count?: number } | null)?.count ?? (staff ?? []).filter(x => x.active).length;
  return <LocalizedServer><main className={s.page}>
    <section className={s.hero}>
      <p className={s.eyebrow}>Asistencia · Configuración</p>
      <h1>Personal sin correo</h1>
      <p className={s.lead}>Da de alta a personas que no tienen correo ni cuenta. Checan en el quiosco de su responsable con su número de empleado y un PIN personal. Cuando tengan cuenta, vincúlala a su ficha y conservan su historial.</p>
      <p><Link className={s.btnGhost} href={`/asistencia/quiosco?empresa=${org}`}>Abrir quiosco</Link> <Link className={s.btnGhost} href={`/asistencia/configuracion?empresa=${org}#empleados`}>Empleados</Link></p>
    </section>
    <section className={s.panel} aria-labelledby="cupo">
      <h2 id="cupo">Cupo del contrato</h2>
      {activeContract == null ? <p className={s.muted}>La empresa no tiene un contrato vigente con límite de licencias.</p> :
        <p>Licencias usadas: <strong>{Number(used ?? 0)}</strong> · Fichas activas sin cuenta: <strong>{unlinkedCount}</strong> · Límite del contrato: <strong>{activeContract}</strong>. Cada ficha activa sin cuenta ocupa un lugar además de las licencias usadas.</p>}
    </section>
    <StaffWithoutEmailBoard organizationId={org}
      staff={(staff ?? []).map(x => ({ id: x.id, number: x.employee_number, name: x.display_name, active: x.active, hasPin: pinBy.has(x.id), locked: !!pinBy.get(x.id)?.locked_until && Date.parse(pinBy.get(x.id)!.locked_until!) > Date.now(), lastUsed: pinBy.get(x.id)?.last_used_at ?? null }))}
      members={(members ?? []).filter(m => !withRecord.has(m.user_id)).map(m => ({ id: m.user_id, name: m.display_name ?? "Miembro" }))} />
  </main></LocalizedServer>;
}

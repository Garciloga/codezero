import LocalizedServer from "../../components/localization/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminSupabase } from "../../../lib/admin";
import { asistenciaContext } from "../../../lib/time-tracking/page-context";
import { TransferBoard, type TransferBatch, type TransferEmployee, type TransferLog } from "./transfer-board";
import s from "../asistencia.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transferencias de personal", robots: { index: false, follow: false } };

export default async function TransferenciasPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const ctx = await asistenciaContext(empresa);
  if (!ctx || !["owner", "admin", "manager"].includes(ctx.role ?? "")) notFound();
  const org = ctx.organizationId;
  const admin = createAdminSupabase();
  const [{ data: employees }, { data: branches }, { data: departments }, { data: transfers }, { data: log }] = await Promise.all([
    admin.from("tt_employees").select("id,display_name,employee_number,branch_id,department_id").eq("organization_id", org).eq("active", true).order("display_name").limit(2000),
    admin.from("tt_branches").select("id,name,active").eq("organization_id", org).order("name"),
    admin.from("tt_departments").select("id,name").eq("organization_id", org).order("name"),
    admin.from("tt_employee_transfers").select("id,batch_id,employee_id,from_branch_id,to_branch_id,from_department_id,to_department_id,kind,effective_on,ends_on,reason,status,requested_by,decided_at,decision_comment,sole_admin_self_approval,revert_skipped,created_at").eq("organization_id", org).order("created_at", { ascending: false }).limit(300),
    admin.from("tt_employee_assignment_log").select("id,employee_id,from_branch_id,to_branch_id,from_department_id,to_department_id,source,changed_at").eq("organization_id", org).order("changed_at", { ascending: false }).limit(50),
  ]);
  const people = new Map((employees ?? []).map(e => [e.id, e]));
  const missing = [...new Set((transfers ?? []).map(t => t.employee_id).concat((log ?? []).map(l => l.employee_id)).filter(id => !people.has(id)))];
  const { data: former } = missing.length ? await admin.from("tt_employees").select("id,display_name,employee_number,branch_id,department_id").eq("organization_id", org).in("id", missing) : { data: [] };
  const names: Record<string, string> = {};
  for (const e of [...(employees ?? []), ...(former ?? [])]) names[e.id] = `${e.display_name} (${e.employee_number})`;
  const batches = new Map<string, TransferBatch>();
  for (const t of transfers ?? []) {
    const b = batches.get(t.batch_id) ?? { batchId: t.batch_id, kind: t.kind, effectiveOn: t.effective_on, endsOn: t.ends_on, reason: t.reason, toBranchId: t.to_branch_id, toDepartmentId: t.to_department_id, createdAt: t.created_at, mine: t.requested_by === ctx.userId, rows: [] as TransferBatch["rows"] };
    b.rows.push({ id: t.id, employeeId: t.employee_id, status: t.status, fromBranchId: t.from_branch_id, fromDepartmentId: t.from_department_id, comment: t.decision_comment, selfApproved: t.sole_admin_self_approval, revertSkipped: t.revert_skipped });
    batches.set(t.batch_id, b);
  }
  return <LocalizedServer><main className={s.page}>
    <section className={s.hero}>
      <p className={s.eyebrow}>Asistencia · Equipo</p>
      <h1>Transferencias de personal</h1>
      <p className={s.lead}>Mueve a una o varias personas a otra sucursal o departamento, de forma permanente o temporal. Toda transferencia se aprueba antes de aplicarse y queda en el historial; no es una baja ni cuenta como rotación.</p>
      <p><Link className={s.btnGhost} href={`/asistencia/equipo?empresa=${org}`}>← Asistencia del equipo</Link></p>
    </section>
    <TransferBoard organizationId={org} canDecide={ctx.isAdmin}
      employees={(employees ?? []) as TransferEmployee[]}
      branches={(branches ?? []).filter(b => b.active).map(b => ({ id: b.id, name: b.name }))}
      allBranches={Object.fromEntries((branches ?? []).map(b => [b.id, b.name]))}
      departments={Object.fromEntries((departments ?? []).map(d => [d.id, d.name]))}
      names={names} batches={[...batches.values()]} log={(log ?? []) as TransferLog[]} />
  </main></LocalizedServer>;
}

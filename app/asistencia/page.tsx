import Link from "next/link";
import { notFound } from "next/navigation";
import { asistenciaContext, BUCKET_LABEL, EXCEPTION_LABEL, fmtMinutes, PUNCH_LABEL, SESSION_STATE_LABEL, ttDateTime } from "../../lib/time-tracking/page-context";
import { Checada } from "./checada";
import { CorrectionForm } from "./correction-form";
import { SignPeriod } from "./sign-period";
import s from "./asistencia.module.css";

export const dynamic = "force-dynamic";
const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" });

export default async function AsistenciaPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const ctx = await asistenciaContext(empresa);
  if (!ctx) notFound();
  const { supabase, organizationId, employeeId } = ctx;
  if (!employeeId) return (
    <main className={s.page}>
      <section className={s.hero}><p className={s.eyebrow}>Asistencia · {ctx.organizationName}</p><h1>Aún no tienes ficha de empleado</h1>
        <p className={s.lead}>Para registrar entradas y salidas, un administrador debe darte de alta en el control de asistencia.</p></section>
      {ctx.isManager && <Link className={s.btn} href={`/asistencia/equipo?empresa=${organizationId}`}>Ir a la asistencia del equipo</Link>}
      <p><Link className={s.btnGhost} href={`/time-off?empresa=${organizationId}`}>Abrir Time Off · Vacaciones y ausencias</Link></p>
    </main>
  );
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
  const [{ data: cards }, { data: exceptions }, { data: corrections }, { data: sessions }, { data: periods }, { data: signoffs }] = await Promise.all([
    supabase.from("tt_calculated_timecards").select("id,work_date_local,worked_minutes,overtime_minutes,status,tt_timecard_pay_buckets(bucket,minutes)").eq("employee_id", employeeId).gte("work_date_local", since).order("work_date_local", { ascending: false }),
    supabase.from("tt_attendance_exceptions").select("id,exception_type,severity,occurred_at_utc,resolution").eq("employee_id", employeeId).order("occurred_at_utc", { ascending: false }).limit(10),
    supabase.from("tt_correction_requests").select("id,requested_type,requested_at_utc,status,reason_code").eq("employee_id", employeeId).order("created_at", { ascending: false }).limit(5),
    supabase.from("tt_work_sessions").select("id,work_date_local,state").eq("employee_id", employeeId).order("created_at", { ascending: false }).limit(10),
    supabase.from("tt_payroll_periods").select("id,starts_on,ends_on,status").eq("organization_id", organizationId).in("status", ["OPEN", "IN_REVIEW"]).order("starts_on", { ascending: false }).limit(2),
    supabase.from("tt_employee_period_signoffs").select("period_id,status").eq("employee_id", employeeId),
  ]);
  const signed = new Map((signoffs ?? []).map(x => [x.period_id, x.status]));
  return (
    <main className={s.page}>
      <section className={s.hero}>
        <p className={s.eyebrow}>Asistencia · {ctx.organizationName}</p>
        <h1>Mi asistencia</h1>
        <p className={s.lead}>Registra tu entrada, descansos y salida. Si te quedas sin conexión, tus marcas se guardan en este dispositivo y se envían en cuanto vuelvas a estar en línea.</p>
        <div className={s.row} style={{ marginTop: 12 }}>{ctx.isManager && <Link href={`/asistencia/equipo?empresa=${organizationId}`} className={s.btnGhost}>Asistencia del equipo</Link>}<Link href={"/time-off?empresa=" + organizationId} className={s.btnGhost}>Vacaciones y ausencias</Link> <Link href={"/asistencia/cumplimiento?empresa=" + organizationId} className={s.btnGhost}>Cumplimiento laboral México</Link></div>
      </section>
      <Checada organizationId={organizationId} />
      <div className={s.grid2}>
        <section className={s.panel} aria-labelledby="dias">
          <h2 id="dias">Últimos 14 días</h2>
          {!cards?.length ? <p className={s.empty}>Todavía no hay jornadas calculadas.</p> : (
            <ul className={s.list}>{cards.map(c => (
              <li key={c.id}><div><p className={s.name}>{fmtDate(c.work_date_local)}</p>
                <p className={s.muted}>{((c.tt_timecard_pay_buckets ?? []) as { bucket: string; minutes: number }[]).filter(b => b.minutes > 0 && b.bucket !== "UNPAID_MEAL_DEDUCTION").map(b => `${BUCKET_LABEL[b.bucket] ?? b.bucket}: ${fmtMinutes(b.minutes)}`).join(" · ")}</p></div>
                <span className={s.badge}>{fmtMinutes(c.worked_minutes)}{c.status === "NEEDS_REVIEW" ? " · en revisión" : ""}</span></li>))}</ul>)}
        </section>
        <section className={s.panel} aria-labelledby="avisos">
          <h2 id="avisos">Avisos de asistencia</h2>
          {!exceptions?.length ? <p className={s.empty}>Sin avisos. ¡Todo en orden!</p> : (
            <ul className={s.list}>{exceptions.map(e => (
              <li key={e.id}><div><p className={`${s.name} ${s["sev" + e.severity]}`}>{EXCEPTION_LABEL[e.exception_type] ?? e.exception_type}</p>
                <p className={s.muted}>{ttDateTime(e.occurred_at_utc, ctx.timeZone, "medium")}</p></div>
                <span className={s.badge}>{e.resolution === "PENDING" ? "Pendiente" : e.resolution === "EXCUSED" ? "Justificado" : e.resolution === "REJECTED" ? "Rechazado" : "Resuelto"}</span></li>))}</ul>)}
        </section>
      </div>
      <div className={s.grid2}>
        <section className={s.panel} aria-labelledby="correccion">
          <h2 id="correccion">¿Olvidaste registrar?</h2>
          <CorrectionForm organizationId={organizationId} sessions={(sessions ?? []).map(x => ({ id: x.id, label: `${x.work_date_local ? fmtDate(x.work_date_local) : "Sin fecha"} · ${SESSION_STATE_LABEL[x.state] ?? x.state}` }))} />
          {!!corrections?.length && <ul className={s.list} style={{ marginTop: 12 }}>{corrections.map(c => (
            <li key={c.id}><span>{PUNCH_LABEL[c.requested_type] ?? c.requested_type} · {ttDateTime(c.requested_at_utc, ctx.timeZone)}</span><span className={s.badge}>{c.status === "PENDING" ? "En revisión" : c.status === "APPROVED" ? "Aprobada" : c.status === "REJECTED" ? "Rechazada" : "Cancelada"}</span></li>))}</ul>}
        </section>
        <section className={s.panel} aria-labelledby="firma">
          <h2 id="firma">Firma de periodo</h2>
          {!periods?.length ? <p className={s.empty}>No hay periodos abiertos.</p> : (
            <ul className={s.list}>{periods.map(p => (
              <li key={p.id}><span>{fmtDate(p.starts_on)} – {fmtDate(p.ends_on)}</span>
                <SignPeriod organizationId={organizationId} periodId={p.id} status={signed.get(p.id) ?? "PENDING"} /></li>))}</ul>)}
        </section>
      </div>
    </main>
  );
}

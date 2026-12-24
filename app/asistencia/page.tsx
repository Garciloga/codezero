import Link from "next/link";
import {createAdminSupabase} from "../../lib/admin";
import {readEmploymentGuard} from "../../lib/hr/employment-window-server";
import {dateInZone} from "../../lib/leave/engine";
import { notFound } from "next/navigation";
import { asistenciaContext, BUCKET_LABEL, EXCEPTION_LABEL, fmtMinutes, PUNCH_LABEL, SESSION_STATE_LABEL, ttDateTime } from "../../lib/time-tracking/page-context";
import { Checada } from "./checada";
import { CorrectionForm } from "./correction-form";
import { SignPeriod } from "./sign-period";
import { OvertimeRequest } from "./overtime-request";
import { localeContext } from "../../lib/localization/server";
import { attendanceText } from "../../lib/horizonte/attendance-page";
import { clockTimeLocale } from "../../lib/horizonte/clock-panel";
import s from "./asistencia.module.css";

export const dynamic = "force-dynamic";

export default async function AsistenciaPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const { locale } = await localeContext(), t = attendanceText(locale), timeLocale = clockTimeLocale(locale);
  const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(timeLocale, { weekday: "short", day: "numeric", month: "short" });
  const ctx = await asistenciaContext(empresa);
  if (!ctx || !ctx.canViewTimeTracking) notFound();
  const { supabase, organizationId, employeeId } = ctx;
  if (!employeeId) return (
    <main className={s.page}>
      <section className={s.hero}><p className={s.eyebrow}>{t("Asistencia")} · <span translate="no">{ctx.organizationName}</span></p><h1>{t("Aún no tienes ficha de empleado")}</h1>
        <p className={s.lead}>{t("Para registrar entradas y salidas, un administrador debe darte de alta en el control de asistencia.")}</p></section>
      {ctx.isManager && <Link className={s.btn} href={`/asistencia/equipo?empresa=${organizationId}`}>{t("Ir a la asistencia del equipo")}</Link>}
      {ctx.canViewTimeOff&&<p><Link className={s.btnGhost} href={`/time-off?empresa=${organizationId}`}>{t("Abrir Time Off · Vacaciones y ausencias")}</Link></p>}
    </main>
  );
  const {data:employmentEmployee,error:employmentError}=await createAdminSupabase()
    .from("tt_employees").select("id,user_id,hired_on,terminated_on")
    .eq("organization_id",organizationId).eq("id",employeeId).eq("user_id",ctx.userId).maybeSingle();
  if(employmentError||!employmentEmployee)notFound();
  const employment=await readEmploymentGuard(createAdminSupabase(),organizationId,employmentEmployee);
  const currentDay=dateInZone(new Date().toISOString(),ctx.timeZone);
  const canClockIn=employment.covers(currentDay);
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
  const historySince=employment.firstStart&&employment.firstStart>since?employment.firstStart:since;
  const [{ data: cards }, { data: exceptions }, { data: corrections }, { data: sessions }, { data: periods }, { data: signoffs }] = await Promise.all([
    supabase.from("tt_calculated_timecards").select("id,work_date_local,worked_minutes,overtime_minutes,status,tt_timecard_pay_buckets(bucket,minutes)").eq("employee_id", employeeId).gte("work_date_local", historySince).order("work_date_local", { ascending: false }),
    supabase.from("tt_attendance_exceptions").select("id,exception_type,severity,occurred_at_utc,resolution").eq("employee_id", employeeId).order("occurred_at_utc", { ascending: false }).limit(10),
    supabase.from("tt_correction_requests").select("id,requested_type,requested_at_utc,status,reason_code").eq("employee_id", employeeId).order("created_at", { ascending: false }).limit(5),
    supabase.from("tt_work_sessions").select("id,work_date_local,state").eq("employee_id", employeeId).order("created_at", { ascending: false }).limit(10),
    supabase.from("tt_payroll_periods").select("id,starts_on,ends_on,status").eq("organization_id", organizationId).in("status", ["OPEN", "IN_REVIEW"]).order("starts_on", { ascending: false }).limit(2),
    supabase.from("tt_employee_period_signoffs").select("period_id,status").eq("employee_id", employeeId),
  ]);
  const visibleCards=(cards??[]).filter(c=>employment.covers(c.work_date_local));
  const visibleExceptions=(exceptions??[]).filter(e=>employment.covers(dateInZone(e.occurred_at_utc,ctx.timeZone)));
  const visibleCorrections=(corrections??[]).filter(c=>employment.covers(dateInZone(c.requested_at_utc,ctx.timeZone)));
  const visibleSessions=(sessions??[]).filter(x=>x.work_date_local&&employment.covers(x.work_date_local));
  const visiblePeriods=(periods??[]).filter(p=>!employment.windows.length||
    employment.windows.some(w=>w.start<=p.ends_on&&(!w.end||w.end>=p.starts_on)));
  const signed = new Map((signoffs ?? []).map(x => [x.period_id, x.status]));
  return (
    <main className={s.page}>
      <section className={s.hero}>
        <p className={s.eyebrow}>{t("Asistencia")} · <span translate="no">{ctx.organizationName}</span></p>
        <h1>{t("Mi asistencia")}</h1>
        <p className={s.lead}>{t("Registra tu entrada, descansos y salida. Si te quedas sin conexión, tus marcas se guardan en este dispositivo y se envían en cuanto vuelvas a estar en línea.")}</p>
        <div className={s.row} style={{ marginTop: 12 }}>{ctx.isManager && <Link href={`/asistencia/equipo?empresa=${organizationId}`} className={s.btnGhost}>{t("Asistencia del equipo")}</Link>}{ctx.canViewTimeOff&&<Link href={"/time-off?empresa=" + organizationId} className={s.btnGhost}>{t("Vacaciones y ausencias")}</Link>} <Link href={"/asistencia/historial?empresa=" + organizationId} className={s.btnGhost}>{t("Historial mensual")}</Link> <Link data-web-only="true" href={"/asistencia/cumplimiento?empresa=" + organizationId} className={s.btnGhost}>{t("Cumplimiento laboral México")}</Link></div>
      </section>
      {!ctx.canEditTimeTracking?<section className={s.panel}><h2>{t("Solo consulta")}</h2><p>{t("Tu administrador desactivó las modificaciones de asistencia. Puedes revisar tu historial.")}</p></section>:canClockIn?<Checada organizationId={organizationId} employeeId={employeeId} />:
        <section className={s.panel}><h2>{t("Fuera de la vigencia del contrato")}</h2>
          <p>{t("No es posible iniciar una jornada antes del ingreso o después de la finalización laboral. Consulta tu historial o solicita la revisión del contrato.")}</p>
        </section>}
      {ctx.canEditTimeTracking && canClockIn && <OvertimeRequest organizationId={organizationId} />}
      <div className={s.grid2}>
        <section className={s.panel} aria-labelledby="dias">
          <h2 id="dias">{t("Últimos 14 días")}</h2>
          {!visibleCards.length ? <p className={s.empty}>{t("Todavía no hay jornadas calculadas.")}</p> : (
            <ul className={s.list}>{visibleCards.map(c => (
              <li key={c.id}><div><p className={s.name}>{fmtDate(c.work_date_local)}</p>
                <p className={s.muted}>{((c.tt_timecard_pay_buckets ?? []) as { bucket: string; minutes: number }[]).filter(b => b.minutes > 0 && b.bucket !== "UNPAID_MEAL_DEDUCTION").map(b => `${t(BUCKET_LABEL[b.bucket] ?? b.bucket)}: ${fmtMinutes(b.minutes)}`).join(" · ")}</p></div>
                <span className={s.badge}>{fmtMinutes(c.worked_minutes)}{c.status === "NEEDS_REVIEW" ? " · " + t("en revisión") : ""}</span></li>))}</ul>)}
        </section>
        <section className={s.panel} aria-labelledby="avisos">
          <h2 id="avisos">{t("Avisos de asistencia")}</h2>
          {!visibleExceptions.length ? <p className={s.empty}>{t("Sin avisos. ¡Todo en orden!")}</p> : (
            <ul className={s.list}>{visibleExceptions.map(e => (
              <li key={e.id}><div><p className={`${s.name} ${s["sev" + e.severity]}`}>{t(EXCEPTION_LABEL[e.exception_type] ?? e.exception_type)}</p>
                <p className={s.muted}>{ttDateTime(e.occurred_at_utc, ctx.timeZone, "medium", timeLocale)}</p></div>
                <span className={s.badge}>{e.resolution === "PENDING" ? t("Pendiente") : e.resolution === "EXCUSED" ? t("Justificado") : e.resolution === "REJECTED" ? t("Rechazado") : t("Resuelto")}</span></li>))}</ul>)}
        </section>
      </div>
      <div className={s.grid2}>
        <section className={s.panel} aria-labelledby="correccion">
          <h2 id="correccion">{t("¿Olvidaste registrar?")}</h2>
          {ctx.canEditTimeTracking&&<CorrectionForm organizationId={organizationId} sessions={visibleSessions.map(x => ({ id: x.id, label: `${x.work_date_local ? fmtDate(x.work_date_local) : t("Sin fecha")} · ${t(SESSION_STATE_LABEL[x.state] ?? x.state)}` }))} />}
          {!!visibleCorrections.length && <ul className={s.list} style={{ marginTop: 12 }}>{visibleCorrections.map(c => (
            <li key={c.id}><span>{t(PUNCH_LABEL[c.requested_type] ?? c.requested_type)} · {ttDateTime(c.requested_at_utc, ctx.timeZone, "short", timeLocale)}</span><span className={s.badge}>{c.status === "PENDING" ? t("En revisión") : c.status === "APPROVED" ? t("Aprobada") : c.status === "REJECTED" ? t("Rechazada") : t("Cancelada")}</span></li>))}</ul>}
        </section>
        <section className={s.panel} aria-labelledby="firma">
          <h2 id="firma">{t("Firma de periodo")}</h2>
          {!visiblePeriods.length ? <p className={s.empty}>{t("No hay periodos abiertos.")}</p> : (
            <ul className={s.list}>{visiblePeriods.map(p => (
              <li key={p.id}><span>{fmtDate(p.starts_on)} – {fmtDate(p.ends_on)}</span>
                {ctx.canEditTimeTracking?<SignPeriod organizationId={organizationId} periodId={p.id} status={signed.get(p.id) ?? "PENDING"} />:<span className={s.muted}>{t("Solo consulta")}</span>}</li>))}</ul>)}
        </section>
      </div>
    </main>
  );
}

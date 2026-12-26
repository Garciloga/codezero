import Link from "next/link";
import {isUuid} from "../../../lib/time-tracking/server";
import {createAdminSupabase} from "../../../lib/admin";
import {loadOvertimeMetrics} from "../../../lib/time-tracking/overtime-metrics";
import {OvertimeInbox,type OvertimeInboxItem} from "./overtime-inbox";
import {AttendanceReport} from "./attendance-report";
import {PresenceReviewInbox} from "./presence-review-inbox";
import {OfflineRecoveryInbox} from "./offline-recovery-inbox";
import { notFound } from "next/navigation";
import { asistenciaContext, CORRECTION_REASON_LABEL, EXCEPTION_LABEL, OPEN_SHIFT_REASON_LABEL, PUNCH_LABEL, SESSION_STATE_LABEL, ttDateTime, ttTime } from "../../../lib/time-tracking/page-context";
import { SignPeriod } from "../sign-period";
import { CorrectionReview, ExceptionsBoard, PeriodForm, PeriodLock } from "./board";
import { localeContext } from "../../../lib/localization/server";
import { teamAttendanceText } from "../../../lib/horizonte/team-attendance";
import { clockTimeLocale, type ClockText } from "../../../lib/horizonte/clock-panel";
import s from "../asistencia.module.css";
import { Button } from "../../ui";
import { Users, Clock3, Coffee, TriangleAlert, CalendarDays, ShieldCheck, ClipboardCheck, Zap, ArrowRight, BarChart3 } from "lucide-react";
import { JourneyClock } from "../configuracion/journey-clock";
import ec from "./command-center.module.css";

export const dynamic = "force-dynamic";
/** Motivos que guarda el servidor en los tickets de RR. HH. y en el detalle de una anomalía. */
const REASON_LABEL: Record<string, string> = { INJURY_OR_INCIDENT: "Lesión o incidente", MISSED_BREAKS: "No tomó todos sus descansos", WORKED_OFF_CLOCK: "Trabajó tiempo sin registrar" };
const SIGN_LABEL: Record<string, string> = { PENDING: "Pendiente", EMPLOYEE_SIGNED: "Firmado", SUPERVISOR_APPROVED: "Aprobado", DISPUTED: "Disputado", REJECTED: "Rechazado" };

type DashboardSearch = { empresa?: string; periodo?: string } & Partial<Record<"resSucursal" | "resDepartamento" | "resEquipo" | "resSupervisor",string|string[]>>;
export default async function EquipoAsistenciaPage({ searchParams }: { searchParams: Promise<DashboardSearch> }) {
  const { empresa, periodo, resSucursal, resDepartamento, resEquipo, resSupervisor } = await searchParams;
  const ctx = await asistenciaContext(empresa);
  const { locale } = await localeContext(), tr = teamAttendanceText(locale), timeLocale = clockTimeLocale(locale);
  const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(timeLocale, { day: "numeric", month: "short" });
  const reasons = (codes: string[]) => codes.map(code => tr(REASON_LABEL[code] ?? EXCEPTION_LABEL[code] ?? code)).join(", ");
  if (!ctx || !ctx.isManager || !ctx.canViewTimeTracking) notFound();
  const { supabase, organizationId: org } = ctx;
  const admin=createAdminSupabase();
  const validDailyFilters = [resSucursal,resDepartamento,resEquipo,resSupervisor].every(value => !value || isUuid(value));
  const dailyFilters = {p_branch:isUuid(resSucursal) ? resSucursal : null,p_department:isUuid(resDepartamento) ? resDepartamento : null,
    p_team:isUuid(resEquipo) ? resEquipo : null,p_supervisor:isUuid(resSupervisor) ? resSupervisor : null};
  const [{data:overtimeInbox,error:overtimeInboxError},overtimeMetrics,branches,departments,rotationPlans,teams,supervisors,dailyMetrics]=await Promise.all([
    admin.rpc("tt_overtime_inbox",{t:org,a:ctx.userId,max_rows:150}),
    loadOvertimeMetrics({admin,org,isAdmin:ctx.isAdmin,userId:ctx.userId},ctx.timeZone).catch(()=>null),
    ctx.isAdmin ? supabase.from("tt_branches").select("id,name",{count:"exact"}).eq("organization_id",org).order("name").order("id") : null,
    ctx.isAdmin ? supabase.from("tt_departments").select("id,name",{count:"exact"}).eq("organization_id",org).order("name").order("id") : null,
    ctx.isAdmin ? supabase.from("tt_rotation_plans").select("id,name",{count:"exact"}).eq("organization_id",org).order("name").order("id") : null,
    ctx.isAdmin ? supabase.from("organization_teams").select("id,name",{count:"exact"}).eq("organization_id",org).order("name").order("id") : null,
    ctx.isAdmin ? supabase.from("organization_memberships").select("id:user_id,name:display_name",{count:"exact"})
      .eq("organization_id",org).eq("active",true).in("role",["owner","admin","manager","supervisor"]).order("display_name").order("user_id") : null,
    ctx.isAdmin && validDailyFilters
      ? admin.rpc("tt_dashboard_daily_metrics",{p_organization:org,p_actor:ctx.userId,...dailyFilters}).maybeSingle() : null,
  ]);
  const [{ data: employees, count: employeeCount, error: employeeError }, { data: open, count: openCount, error: openError }, { data: exceptions, count: exceptionCount, error: exceptionError }, { data: corrections, count: correctionCount, error: correctionError }, { data: periods }, { data: openShifts, count: shiftCount, error: shiftError }, { data: tickets }, breaks, provisional] = await Promise.all([
    supabase.from("tt_employees").select("id,user_id,display_name,employee_number", { count: "exact" }).eq("organization_id", org).eq("active", true).order("display_name").order("id"),
    supabase.from("tt_work_sessions").select("id,employee_id,state,clock_in_utc", { count: "exact" }).eq("organization_id", org).in("state", ["WORKING", "ON_BREAK", "ON_MEAL"]).order("clock_in_utc").order("id"),
    supabase.from("tt_attendance_exceptions").select("id,employee_id,exception_type,severity,occurred_at_utc,detail,blocks_auto_approval", { count: "exact" }).eq("organization_id", org).eq("resolution", "PENDING").order("occurred_at_utc", { ascending: false }).order("id").limit(150),
    supabase.from("tt_correction_requests").select("id,employee_id,requested_type,requested_at_utc,reason_code,comment", { count: "exact" }).eq("organization_id", org).eq("status", "PENDING").order("created_at").order("id").limit(50),
    supabase.from("tt_payroll_periods").select("id,starts_on,ends_on,status,export_sha256").eq("organization_id", org).order("starts_on", { ascending: false }).limit(6),
    supabase.from("tt_open_shifts").select("id,start_utc,end_utc,role,reason,tt_open_shift_bids(id)", { count: "exact" }).eq("organization_id", org).eq("status", "OPEN").order("start_utc").order("id").limit(20),
    ctx.isAdmin ? supabase.from("tt_hr_tickets").select("id,employee_id,priority,category,reasons,created_at").eq("organization_id", org).neq("status", "RESOLVED").order("created_at", { ascending: false }).limit(20) : Promise.resolve({ data: [] as { id: string; employee_id: string; priority: string; category: string; reasons: string[]; created_at: string }[] }),
    ctx.isAdmin ? supabase.from("tt_work_sessions").select("id",{count:"exact",head:true})
      .eq("organization_id",org).in("state",["ON_BREAK","ON_MEAL"]) : null,
    ctx.isAdmin ? admin.from("tt_presence_shield_evidence").select("id",{count:"exact",head:true})
      .eq("organization_id",org).eq("result","PROVISIONAL").eq("review_status","PENDING") : null,
  ]);
  // Enlace al historial: admin/RR. HH. toda la empresa; líderes solo sus reportes directos activos
  // (la autorización real se repite en el servidor con canAccessEmployeeAttendance).
  const reportIds = ctx.isAdmin ? null : await admin.from("organization_memberships").select("user_id").eq("organization_id", org).eq("reports_to", ctx.userId).eq("active", true);
  const reportSet = new Set((reportIds?.data ?? []).map(r => r.user_id));
  const historyPeople = (employees ?? []).filter(e => ctx.isAdmin || e.id === ctx.employeeId || (e.user_id && reportSet.has(e.user_id)));
  const name = new Map((employees ?? []).map(e => [e.id, `${e.display_name} (${e.employee_number})`]));
  const who = (id: string) => name.get(id) ?? tr("Empleado");
  const period = (periods ?? []).find(p => p.id === periodo) ?? (periods ?? []).find(p => p.status === "OPEN" || p.status === "IN_REVIEW") ?? (periods ?? [])[0];
  const [signoffResult, cardResult] = period ? await Promise.all([
    supabase.from("tt_employee_period_signoffs").select("employee_id,status",{count:"exact"}).eq("organization_id",org).eq("period_id", period.id),
    supabase.from("tt_calculated_timecards").select("employee_id,worked_minutes,overtime_minutes",{count:"exact"}).eq("organization_id",org).eq("period_id", period.id),
  ]) : [null,null];
  const cardsComplete = Boolean(cardResult && !cardResult.error && Array.isArray(cardResult.data) &&
    cardResult.count === cardResult.data.length);
  const signoffsComplete = Boolean(signoffResult && !signoffResult.error && Array.isArray(signoffResult.data) &&
    signoffResult.count === signoffResult.data.length);
  const periodCards = cardResult?.error ? null : cardResult?.data;
  const signoffs = signoffResult?.error ? null : signoffResult?.data;
  const totals = new Map<string, { worked: number; ot: number }>();
  for (const c of periodCards ?? []) { const t = totals.get(c.employee_id) ?? { worked: 0, ot: 0 }; t.worked += c.worked_minutes; t.ot += c.overtime_minutes; totals.set(c.employee_id, t); }
  const sign = new Map((signoffs ?? []).map(x => [x.employee_id, x.status]));
  const daily = dailyMetrics?.error ? null : dailyMetrics?.data as {
    local_day: string; time_zone: string; late_people: number; absence_coverage_people: number; verified_entry_people: number;
    verified_entries_by_branch: {id:string;name:string;people:number}[];
    active_people: number; open_sessions: number; people_on_break: number; pending_provisional: number;
    pending_exceptions: number; pending_corrections: number; open_shifts: number;
    shifts_started_today: number; shifts_with_entry_today: number; shifts_without_entry_today: number; shifts_upcoming_today: number;
    shifts_in_progress_without_entry: number; shifts_ended_without_entry: number;
    shifts_with_entry_and_exit: number; shifts_ended_without_exit: number;
  } | null | undefined;
  const allowUnfilteredFallback = validDailyFilters && Object.values(dailyFilters).every(value => value === null);
  const total = (filtered: number | undefined, unfiltered: number | null | undefined) =>
    filtered ?? (allowUnfilteredFallback ? unfiltered : null);

  const kpis = [
    {label:tr("Colaboradores activos"),value:ctx.isAdmin ? total(daily?.active_people,employeeError ? null : employeeCount) : null,icon:Users,href:"#historial-personas",tone:"green",detail:tr("Plantilla activa")},
    {label:tr("Sesiones activas"),value:total(daily?.open_sessions,openError ? null : openCount),icon:Clock3,href:"#enturno",tone:"green",detail:tr("Jornadas abiertas")},
    {label:tr("En descanso o comida"),value:total(daily?.people_on_break,breaks?.error ? null : breaks?.count),icon:Coffee,href:"#enturno",tone:"amber",detail:tr("Pausas registradas")},
    {label:tr("Retardos de hoy"),value:daily?.late_people,icon:Clock3,href:"#indicadores-hoy",tone:"red",detail:tr("Según registro de hoy")},
    {label:tr("Anomalías pendientes"),value:total(daily?.pending_exceptions,exceptionError ? null : exceptionCount),icon:TriangleAlert,href:"#anomalias",tone:"amber",detail:tr("Requieren revisión")},
    {label:tr("Turnos por cubrir"),value:total(daily?.open_shifts,shiftError ? null : shiftCount),icon:CalendarDays,href:"#cobertura",tone:"purple",detail:tr("Pendientes de cobertura")},
  ].filter(k=>ctx.isAdmin || ![tr("Colaboradores activos"),tr("Retardos de hoy"),tr("En descanso o comida")].includes(k.label));
  const priorities = [
    ...(ctx.isAdmin ? [{label:tr("Registros provisionales"),description:tr("Revisar evidencia y fichajes"),value:provisional?.error ? null : provisional?.count,icon:ShieldCheck,href:"#presence-review",tone:"amber"}] : []),
    {label:tr("Correcciones solicitadas"),description:tr("Revisar solicitudes de asistencia"),value:correctionError ? null : correctionCount,icon:ClipboardCheck,href:"#correcciones",tone:"purple"},
    {label:tr("Horas extra por revisar"),description:tr("Solicitudes cargadas en la bandeja"),value:overtimeInboxError || !Array.isArray(overtimeInbox) ? null : overtimeInbox.length,icon:Clock3,href:"#overtime-review",tone:"green"},
    {label:tr("Anomalías pendientes"),description:tr("Revisar incidencias de asistencia"),value:exceptionError ? null : exceptionCount,icon:TriangleAlert,href:"#anomalias",tone:"red"},
  ];
  const coverage = daily && daily.shifts_started_today > 0 && daily.shifts_with_entry_today >= 0 && daily.shifts_with_entry_today <= daily.shifts_started_today
    ? Math.round(1000*daily.shifts_with_entry_today/daily.shifts_started_today)/10 : null;
  const visibleSessions = openError ? [] : (open ?? []).slice(0,6);
  const employeeById = new Map((employees ?? []).map(e=>[e.id,e]));
  const historySet = new Set(historyPeople.map(e=>e.id));
  return (
    <main className={s.page+" "+ec.page}>
      <header className={ec.heading}>
        <CalendarDays size={34} aria-hidden="true"/>
        <div><p><span translate="no">{ctx.organizationName}</span> · {tr("Asistencia")}</p><h1>{tr("Asistencia del equipo")}</h1><p>{tr("Monitorea la asistencia, turnos y actividad de tu equipo.")}</p></div>
      </header>
      <section className={ec.banner} aria-label={tr("Centro de control de asistencia")}>
        <div><h2>{tr("Tu equipo,")} <span>{tr("en tiempo real")}</span></h2><p>{tr("Asistencia, turnos y actividad en un solo lugar.")}</p><p>{tr("Consulta al cargar la página")} · {ctx.timeZone}</p></div>
        <div className={ec.art}><JourneyClock/></div>
      </section>
      <nav className={ec.quickLinks} aria-label={tr("Accesos de asistencia")}><Link className={ec.shortcut} href={`/asistencia?empresa=${org}`}>{tr("Mi asistencia")}</Link> <Link className={ec.shortcut} href={`/asistencia/configuracion?empresa=${org}`}>{ctx.isAdmin ? tr("Configuración") : tr("Turnos")}</Link> {ctx.canViewTimeOff&&<Link className={ec.shortcut} href={"/time-off?empresa=" + org}>{tr("Vacaciones y ausencias")}</Link>} {ctx.isAdmin && <Link className={ec.shortcut} href={"/asistencia/cumplimiento?empresa=" + org}>{tr("Cumplimiento México")}</Link>} {["owner","admin","manager"].includes(ctx.role ?? "") && <Link className={ec.shortcut} href={"/asistencia/transferencias?empresa=" + org}>{tr("Transferencias de personal")}</Link>} <Link className={ec.shortcut} href={"/asistencia/quiosco?empresa=" + org}>{tr("Quiosco de asistencia")}</Link><Link className={ec.shortcut} href={`/asistencia/equipo?${new URLSearchParams({empresa:org,...(period ? {periodo:period.id} : {}),...(dailyFilters.p_branch ? {resSucursal:dailyFilters.p_branch} : {}),...(dailyFilters.p_department ? {resDepartamento:dailyFilters.p_department} : {}),...(dailyFilters.p_team ? {resEquipo:dailyFilters.p_team} : {}),...(dailyFilters.p_supervisor ? {resSupervisor:dailyFilters.p_supervisor} : {})}).toString()}`}>{tr("Actualizar vista")}</Link></nav>
      {ctx.isAdmin && <section aria-labelledby="resumen-asistencia">
        <h2 id="resumen-asistencia" className={ec.filterNote}>{tr("Indicadores de asistencia de la empresa")}</h2>
        <form method="get" action="/asistencia/equipo#resumen-asistencia" className={ec.filters}>
          <input type="hidden" name="empresa" value={org}/>
          {period && <input type="hidden" name="periodo" value={period.id}/>}
          <DailyFilter label={tr("Sucursal actual")} name="resSucursal" value={dailyFilters.p_branch ?? undefined} catalog={branches} tr={tr}/>
          <DailyFilter label={tr("Departamento actual")} name="resDepartamento" value={dailyFilters.p_department ?? undefined} catalog={departments} tr={tr}/>
          <DailyFilter label={tr("Equipo actual")} name="resEquipo" value={dailyFilters.p_team ?? undefined} catalog={teams} tr={tr}/>
          <DailyFilter label={tr("Supervisor directo actual")} name="resSupervisor" value={dailyFilters.p_supervisor ?? undefined} catalog={supervisors} tr={tr}/>
          <div className={ec.filterActions}><Button variant="secondary" type="submit">{tr("Filtrar indicadores")}</Button>
          <Link className={s.btnGhost} href={`/asistencia/equipo?empresa=${org}${period ? "&periodo=" + period.id : ""}#resumen-asistencia`}>{tr("Quitar filtros")}</Link><span>{daily?.local_day ?? tr("Hoy")} · {ctx.timeZone}</span></div>
        </form>
        {!validDailyFilters && <p role="alert">{tr("Revisa los filtros de los indicadores de hoy.")}</p>}
        <p className={ec.filterNote}>{tr("Los filtros se aplican únicamente a los indicadores y cobertura del resumen. Las listas de trabajo conservan su alcance autorizado.")}</p>
      </section>}
      <section className={ec.kpis} aria-label={tr("Indicadores de asistencia")}>
        {kpis.map(({icon:Icon,...k})=><a className={ec.kpi} data-tone={k.tone} href={k.href} key={k.label}><Icon size={25} aria-hidden="true"/><div><strong>{k.value ?? "—"}</strong><small>{k.label}</small></div><em>{k.value == null ? tr("No disponible") : k.detail}</em></a>)}
      </section>
      <div className={ec.columns}>
        <section className={ec.card} aria-labelledby="actividad-equipo">
          <div className={ec.cardHead}><Users size={23} aria-hidden="true"/><h2 id="actividad-equipo">{tr("Actividad del equipo")}</h2><a href="#enturno">{tr("Ver sesiones activas")} <ArrowRight size={14} aria-hidden="true"/></a></div>
          <p className={ec.filterNote}>{tr("Sesiones abiertas · alcance autorizado · {x} registros", { x: openError ? "—" : openCount ?? "—" })}</p>
          {openError ? <p role="alert">{tr("No fue posible consultar la actividad.")}</p> : !visibleSessions.length ? <p className={s.empty}>{tr("No hay sesiones activas.")}</p> : <div className={ec.tableScroll}><table className={ec.activity}><thead><tr><th scope="col">{tr("Colaborador")}</th><th scope="col">{tr("Entrada")}</th><th scope="col">{tr("Estado")}</th><th scope="col">{tr("Historial")}</th></tr></thead><tbody>
            {visibleSessions.map(session=>{const e=employeeById.get(session.employee_id);const label=e?.display_name ?? tr("Empleado");return <tr key={session.id}><td><div className={ec.person}><span className={ec.avatar} aria-hidden="true">{label.trim().split(/\s+/).slice(0,2).map((w:string)=>w.charAt(0)).join("").toUpperCase()}</span><span><strong>{label}</strong><small>{e?.employee_number ?? ""}</small></span></div></td><td>{session.clock_in_utc ? ttTime(session.clock_in_utc,ctx.timeZone,timeLocale) : "—"}</td><td><span className={ec.status} data-break={session.state==="ON_BREAK"||session.state==="ON_MEAL"}>{tr(SESSION_STATE_LABEL[session.state] ?? session.state)}</span></td><td>{!reportIds?.error && historySet.has(session.employee_id) ? <Link href={`/asistencia/historial?empresa=${org}&empleado=${session.employee_id}`} className={ec.shortcut}>{tr("Ver")}</Link> : "—"}</td></tr>})}
          </tbody></table></div>}
        </section>
        <section className={ec.card} aria-labelledby="prioridades-equipo">
          <div className={ec.cardHead}><Zap size={23} aria-hidden="true"/><h2 id="prioridades-equipo">{tr("Bandeja prioritaria")}</h2></div>
          <div className={ec.priorityList}>{priorities.map(({icon:Icon,...p})=><a className={ec.priority} data-tone={p.tone} href={p.href} key={p.label}><Icon size={22} aria-hidden="true"/><span><strong>{p.label}</strong><small>{p.value == null ? tr("No disponible") : p.description}</small></span><b>{p.value ?? "—"} ›</b></a>)}</div>
        </section>
      </div>
      {ctx.isAdmin && <section className={ec.card+" "+ec.summary} aria-labelledby="resumen-dia">
        <div className={ec.summaryIntro}><BarChart3 size={25} aria-hidden="true"/><h2 id="resumen-dia">{tr("Resumen del día")}</h2><p>{tr("Cobertura y actividad del equipo.")}</p></div>
        <div className={ec.coverage}><span className={ec.ring} aria-hidden="true" style={{background:coverage==null ? "var(--ec-edge)" : `conic-gradient(var(--ec-accent) ${coverage}%, var(--ec-edge) 0)`}}/><div><strong>{coverage==null ? "—" : coverage.toFixed(1)+"%"}</strong><small>{tr("Turnos iniciados con entrada registrada")}{daily ? ` · ${daily.shifts_with_entry_today}/${daily.shifts_started_today}` : ""}</small></div></div>
        {kpis.slice(0,4).map(k=><div key={k.label} className={ec.summaryMetric}><strong>{k.value ?? "—"}</strong><small>{k.label}</small></div>)}
      </section>}
      <nav className={ec.detailHeading} aria-label={tr("Gestión detallada")}><h2>{tr("Gestión y reportes")}</h2><a className={ec.shortcut} href="#overtime-review">{tr("Horas extra")}</a><a className={ec.shortcut} href="#presence-review">Presence Shield</a><a className={ec.shortcut} href="#historial-personas">{tr("Historial")}</a><a className={ec.shortcut} href="#nomina" data-web-only="true">{tr("Periodos")}</a>{ctx.isAdmin && <a className={ec.shortcut} href="#reporte-asistencia" data-web-only="true">{tr("Reportes")}</a>}</nav>
      {ctx.isAdmin && <section className={s.panel} data-web-only="true" aria-labelledby="detalle-resumen-asistencia">
        <h2 id="detalle-resumen-asistencia">{tr("Resumen detallado de asistencia")}</h2>
        <p className={s.muted}>{tr("Los filtros usan las asignaciones actuales y se aplican solo a este resumen y a los indicadores superiores. Los turnos por cubrir se incluyen cuando tienen un turno de origen asociado.")}</p>
        <dl className={s.metrics}>
          {([
            [tr("Colaboradores activos"),total(daily?.active_people,employeeError ? null : employeeCount)],
            [tr("Personas en sesión activa"),total(daily?.open_sessions,openError ? null : openCount)],
            [tr("Personas en descanso o comida"),total(daily?.people_on_break,breaks?.error ? null : breaks?.count)],
            [tr("Provisionales pendientes de revisión"),total(daily?.pending_provisional,provisional?.error ? null : provisional?.count)],
            [tr("Anomalías pendientes"),total(daily?.pending_exceptions,exceptionError ? null : exceptionCount)],
            [tr("Correcciones pendientes"),total(daily?.pending_corrections,correctionError ? null : correctionCount)],
            [tr("Turnos por cubrir"),total(daily?.open_shifts,shiftError ? null : shiftCount)],
          ] as const).map(([label,count])=><div key={label}><dt>{label}</dt><dd>{count ?? tr("No disponible")}</dd></div>)}
        </dl>
        <h3 id="indicadores-hoy">{tr("Indicadores de hoy")}</h3>
        <dl className={s.metrics}>
          <div><dt>{tr("Personas con entrada verificada hoy")}</dt><dd>{daily?.verified_entry_people ?? tr("No disponible")}</dd></div>
          <div><dt>{tr("Personas con retardo hoy")}</dt><dd>{daily?.late_people ?? tr("No disponible")}</dd></div>
          <div><dt>{tr("Personas con ausencia registrada para cobertura hoy")}</dt><dd>{daily?.absence_coverage_people ?? tr("No disponible")}</dd></div>
        </dl>
        <h3>{tr("Entradas verificadas por sucursal")}</h3>
        {daily?.verified_entries_by_branch === undefined ? <p className={s.muted}>{tr("No disponible.")}</p> :
          daily.verified_entries_by_branch.length === 0 ? <p className={s.muted}>{tr("No hay entradas verificadas para este alcance.")}</p> :
          <>
            <p className={s.muted}>{tr("Se usa la sucursal de la evidencia. Una persona puede aparecer en varias sucursales.")}</p>
            <div className={s.tableWrap}><table className={s.table} aria-label={tr("Entradas verificadas por sucursal")}>
              <thead><tr><th scope="col">{tr("Sucursal verificada")}</th><th scope="col">{tr("Personas")}</th></tr></thead>
              <tbody>{daily.verified_entries_by_branch.map(branch => <tr key={branch.id}><th scope="row">{branch.name}</th><td>{branch.people}</td></tr>)}</tbody>
            </table></div>
          </>}
        <h3>{tr("Cobertura de turnos de hoy")}</h3>
        <dl className={s.metrics}>
          {([
            [tr("Turnos iniciados según horario"),daily?.shifts_started_today],
            [tr("Iniciados con entrada registrada"),daily?.shifts_with_entry_today],
            [tr("En curso sin entrada vinculada"),daily?.shifts_in_progress_without_entry],
            [tr("Terminados sin entrada vinculada"),daily?.shifts_ended_without_entry],
            [tr("Turnos con entrada y salida registradas"),daily?.shifts_with_entry_and_exit],
            [tr("Terminados con entrada y sin salida vinculada"),daily?.shifts_ended_without_exit],
            [tr("Turnos por iniciar"),daily?.shifts_upcoming_today],
          ] as const).map(([label,count])=><div key={label}><dt>{label}</dt><dd>{count ?? tr("No disponible")}</dd></div>)}
        </dl>
        <p className={s.muted}>{tr("Las entradas y salidas deben estar aceptadas y vinculadas a la misma sesión del turno. La falta de una entrada vinculada por sí sola no confirma una ausencia.")}</p>
        {daily && <p className={s.muted}>{daily.local_day} · {daily.time_zone}. {tr("Las ausencias incluyen los turnos con cobertura registrada por ausencia o inasistencia.")}</p>}
      </section>}

      {ctx.isAdmin && <div id="reporte-asistencia" data-web-only="true"><AttendanceReport key={org} organizationId={org} queueEnabled={process.env.GARCILOGA_ATTENDANCE_REPORT_WORKER === "1"}
        branches={branches && !branches.error && branches.count === branches.data?.length ? branches.data : null}
        departments={departments && !departments.error && departments.count === departments.data?.length ? departments.data : null}
        rotationPlans={rotationPlans && !rotationPlans.error && rotationPlans.count === rotationPlans.data?.length ? rotationPlans.data : null}
        teams={teams && !teams.error && teams.count === teams.data?.length ? teams.data : null}
        supervisors={supervisors && !supervisors.error && supervisors.count === supervisors.data?.length ? supervisors.data : null}/></div>}

      <div id="overtime-review">{overtimeInboxError?<section className={s.panel}><h2>{tr("Inbox de horas extra")}</h2><p role="alert">{tr("No fue posible cargar las solicitudes pendientes.")}</p></section>:
        <OvertimeInbox organizationId={org} items={Array.isArray(overtimeInbox)?overtimeInbox as OvertimeInboxItem[]:[]} canEdit={!!ctx.canEditTimeTracking}/>}</div>
      <div id="presence-review"><PresenceReviewInbox organizationId={org} canEdit={!!ctx.canEditTimeTracking}/></div>
      {ctx.isAdmin && <OfflineRecoveryInbox organizationId={org} canEdit={!!ctx.canEditTimeTracking} timeZone={ctx.timeZone}/>}
      <section className={s.panel} aria-labelledby="ot-alertas">
        <h2 id="ot-alertas">{tr("Inbox · Alertas de horas extra")} ({overtimeMetrics?.alerts.length ?? "—"})</h2>
        {!overtimeMetrics?<p role="alert">{tr("No fue posible consultar las alertas.")}</p>:
          overtimeMetrics.alerts.length===0?<p className={s.empty}>{tr("Ningún empleado cerca del tope configurado esta semana.")}</p>:
          <ul className={s.list}>{overtimeMetrics.alerts.map(i=><li key={i.employeeId}>
            <span><strong>{i.name}</strong><span className={s.muted}> · {tr("{x} h proyectadas / {y} h de tope", { x: (i.projectedMinutes/60).toFixed(2), y: (i.limitMinutes/60).toFixed(2) })}</span></span>
            <span className={`${s.badge} ${i.level==="EXCEEDED"?s.sevCRITICAL:s.sevHIGH}`}>{i.level==="EXCEEDED"?tr("Tope alcanzado"):tr("Cerca del tope")} · {i.percent}%</span>
          </li>)}</ul>}
      </section>
      <section className={s.panel} data-web-only="true" aria-labelledby="ot-metricas">
        <h2 id="ot-metricas">{tr("Dashboard · Horas extra por empleado")}</h2>
        {overtimeMetrics?<><p className={s.muted}>{tr("Semana del {x}. Alerta a partir del {y}% del tope. Lo proyectado no representa tiempo realmente trabajado ni pagado.", { x: overtimeMetrics.weekStart, y: overtimeMetrics.warningPercent })}</p>
          <div className={s.tableWrap}><table className={s.table}><thead><tr><th>{tr("Empleado")}</th><th>{tr("Trabajadas")}</th><th>{tr("Aprobadas futuras")}</th><th>{tr("Proyección")}</th><th>{tr("Tope")}</th><th>{tr("Estado")}</th></tr></thead>
            <tbody>{overtimeMetrics.items.map(i=><tr key={i.employeeId}><td>{i.name}</td><td>{(i.confirmedMinutes/60).toFixed(2)} h</td>
              <td>{(i.plannedMinutes/60).toFixed(2)} h</td><td>{(i.projectedMinutes/60).toFixed(2)} h</td><td>{i.limitMinutes>0?(i.limitMinutes/60).toFixed(2)+" h":tr("Sin alerta")}</td>
              <td><span className={s.badge}>{i.level==="EXCEEDED"?tr("Tope"):i.level==="NEAR"?tr("Precaución"):tr("Normal")}</span></td></tr>)}
             {!overtimeMetrics.items.length&&<tr><td colSpan={6}>{tr("No hay empleados activos.")}</td></tr>}</tbody></table></div>
          </>:<p role="alert">{tr("Métricas no disponibles; vuelve a intentarlo cuando el servicio de asistencia responda.")}</p>}
      </section>

      <div className={s.grid2}>
        <section className={s.panel} aria-labelledby="enturno">
          <h2 id="enturno">{tr("En turno ahora")} ({openError ? "—" : openCount ?? "—"})</h2>
          <ListCoverage tr={tr} count={openCount} size={open?.length ?? 0} unavailable={!!openError}/>
          {openError || openCount === null ? null : !open?.length ? <p className={s.empty}>{tr("Nadie está en turno en este momento.")}</p> :
            <ul className={s.list}>{open.map(o => <li key={o.id}><span className={s.name}>{who(o.employee_id)}</span><span className={s.badge}>{tr(SESSION_STATE_LABEL[o.state] ?? o.state)} · {tr("desde {x}", { x: o.clock_in_utc ? ttTime(o.clock_in_utc, ctx.timeZone, timeLocale) : "—" })}</span></li>)}</ul>}
        </section>
        <section className={s.panel} aria-labelledby="cobertura">
          <h2 id="cobertura">{tr("Turnos por cubrir")} ({shiftError ? "—" : shiftCount ?? "—"})</h2>
          <ListCoverage tr={tr} count={shiftCount} size={openShifts?.length ?? 0} unavailable={!!shiftError}/>
          {shiftError || shiftCount === null ? null : !openShifts?.length ? <p className={s.empty}>{tr("No hay turnos abiertos.")}</p> :
            <ul className={s.list}>{openShifts.map(o => <li key={o.id}><span>{ttDateTime(o.start_utc, ctx.timeZone, "short", timeLocale)} – {ttTime(o.end_utc, ctx.timeZone, timeLocale)}{o.role ? ` · ${o.role}` : ""}</span><span className={s.badge}>{tr(OPEN_SHIFT_REASON_LABEL[o.reason] ?? o.reason)} · {(o.tt_open_shift_bids ?? []).length === 1 ? tr("1 oferta") : tr("{x} ofertas", { x: (o.tt_open_shift_bids ?? []).length })}</span></li>)}</ul>}
        </section>
      </div>

      {ctx.isAdmin && !!tickets?.length && (
        <section className={s.panel} aria-labelledby="rrhh">
          <h2 id="rrhh">{tr("Tickets prioritarios de RR. HH.")}</h2>
          <ul className={s.list}>{tickets.map(t => <li key={t.id}><span><span className={s.name}>{who(t.employee_id)}</span> <span className={s.muted}>{t.category === "ATTESTATION" ? tr("Atestación") : t.category === "FRAUD_SIGNAL" ? tr("Señal de fraude") : t.category} · {reasons(t.reasons)}</span></span><span className={`${s.badge} ${t.priority === "URGENT" ? s.sevCRITICAL : s.sevHIGH}`}>{t.priority === "URGENT" ? tr("Urgente") : tr("Alta")}</span></li>)}</ul>
        </section>)}

      <section className={s.panel} aria-labelledby="anomalias">
        <h2 id="anomalias">{tr("Anomalías pendientes")} ({exceptionError ? "—" : exceptionCount ?? "—"})</h2>
        <ListCoverage tr={tr} count={exceptionCount} size={exceptions?.length ?? 0} unavailable={!!exceptionError}/>
        {exceptionError || exceptionCount === null ? null : ctx.canEditTimeTracking?<ExceptionsBoard organizationId={org} items={(exceptions ?? []).map(e => ({ id: e.id, who: who(e.employee_id), self: e.employee_id === ctx.employeeId, label: tr(EXCEPTION_LABEL[e.exception_type] ?? e.exception_type), severity: e.severity, at: ttDateTime(e.occurred_at_utc, ctx.timeZone, "short", timeLocale), blocks: e.blocks_auto_approval, detail: summarize(e.detail as Record<string, unknown>, tr, reasons) }))} />:<ul className={s.list}>{(exceptions??[]).map(e=><li key={e.id}>{who(e.employee_id)} · {tr(EXCEPTION_LABEL[e.exception_type]??e.exception_type)} · {ttDateTime(e.occurred_at_utc,ctx.timeZone,"short",timeLocale)}</li>)}</ul>}
      </section>

      <section className={s.panel} aria-labelledby="correcciones">
        <h2 id="correcciones">{tr("Correcciones solicitadas")} ({correctionError ? "—" : correctionCount ?? "—"})</h2>
        <ListCoverage tr={tr} count={correctionCount} size={corrections?.length ?? 0} unavailable={!!correctionError}/>
        {correctionError || correctionCount === null ? null : !corrections?.length ? <p className={s.empty}>{tr("No hay solicitudes pendientes.")}</p> :
          <ul className={s.list}>{corrections.map(c => <li key={c.id}><div><p className={s.name}>{who(c.employee_id)} · {tr(PUNCH_LABEL[c.requested_type] ?? c.requested_type)}</p><p className={s.muted}>{ttDateTime(c.requested_at_utc, ctx.timeZone, "short", timeLocale)} · {tr(CORRECTION_REASON_LABEL[c.reason_code] ?? c.reason_code)}{c.comment ? ` · “${c.comment}”` : ""}</p></div>
            {!ctx.canEditTimeTracking || c.employee_id === ctx.employeeId ? <span className={s.muted}>{!ctx.canEditTimeTracking?tr("Solo consulta"):tr("Tu propia solicitud: la revisa otro supervisor.")}</span> : <CorrectionReview organizationId={org} id={c.id} />}</li>)}</ul>}
      </section>

      <section className={s.panel} aria-labelledby="historial-personas">
        <h2 id="historial-personas">{tr("Historial de asistencia por persona")}</h2>
        {(ctx.isAdmin || employeeError || employeeCount === null) && <ListCoverage tr={tr} count={employeeCount} size={employees?.length ?? 0} unavailable={!!employeeError}/>}
        {employeeError || employeeCount === null ? null : reportIds?.error ? <p role="alert">{tr("No fue posible consultar tus reportes directos.")}</p> : !historyPeople.length ? <p className={s.empty}>{tr("No hay personas con historial disponible.")}</p> :
          <ul className={s.list}>{historyPeople.map(e => <li key={e.id}><span className={s.name}>{e.display_name} <span className={s.muted}>({e.employee_number})</span></span>
            <Link className={s.btnGhost} href={`/asistencia/historial?empresa=${org}&empleado=${e.id}`}>{tr("Ver historial")}</Link></li>)}</ul>}
      </section>

      <section className={s.panel} data-web-only="true" aria-labelledby="nomina">
        <h2 id="nomina">{tr("Periodo de nómina")}</h2>
        {!period ? <p className={s.empty}>{tr("Aún no hay periodos.")}</p> : <>
          <p className={s.row}><span className={s.name}>{fmtDate(period.starts_on)} – {fmtDate(period.ends_on)}</span><span className={s.badge}>{({ OPEN: tr("Abierto"), IN_REVIEW: tr("En revisión"), LOCKED: tr("Cerrado"), EXPORTED: tr("Exportado") } as Record<string, string>)[period.status]}</span>
            {(periods ?? []).length > 1 && (periods ?? []).filter(p => p.id !== period.id).map(p => <Link key={p.id} className={s.muted} href={`/asistencia/equipo?empresa=${org}&periodo=${p.id}`}>{fmtDate(p.starts_on)}</Link>)}</p>
          {(!cardsComplete || !signoffsComplete) && <p role="alert">{tr("El detalle del periodo está incompleto. Consulta el historial individual para revisar las horas y las firmas.")}</p>}
          <div className={s.tableWrap}><table className={s.table}><thead><tr><th>{tr("Empleado")}</th><th>{tr("Horas")}</th><th>{tr("Extra")}</th><th>{tr("Firma")}</th></tr></thead><tbody>
            {[...totals.entries()].map(([id, t]) => <tr key={id}><td>{who(id)}</td><td>{cardsComplete ? (t.worked / 60).toFixed(1) : "—"}</td><td>{cardsComplete ? (t.ot / 60).toFixed(1) : "—"}</td>
              <td>{!signoffsComplete && !sign.has(id) ? <span className={s.muted}>{tr("No disponible")}</span> : period.status === "OPEN" || period.status === "IN_REVIEW" ? (id === ctx.employeeId ? <span className={s.muted}>{tr(SIGN_LABEL[sign.get(id) ?? "PENDING"] ?? sign.get(id))}</span> : ctx.canEditTimeTracking ? <SignPeriod organizationId={org} periodId={period.id} status={sign.get(id) ?? "PENDING"} employeeId={id} /> : <span className={s.muted}>{tr("Solo consulta")}</span>) : <span className={s.badge}>{sign.has(id) ? tr(SIGN_LABEL[sign.get(id)] ?? sign.get(id)) : tr("Sin firma")}</span>}</td></tr>)}
            {cardsComplete && !totals.size && <tr><td colSpan={4} className={s.muted}>{tr("Sin jornadas calculadas en el periodo.")}</td></tr>}
          </tbody></table></div>
          {ctx.isAdmin && ctx.canEditTimeTracking && (period.status === "OPEN" || period.status === "IN_REVIEW" || period.status === "LOCKED") && <PeriodLock organizationId={org} periodId={period.id} resume={period.status === "LOCKED"} />}
          {period.export_sha256 && <p className={s.muted}>{tr("Exportado")} · SHA-256 {period.export_sha256.slice(0, 16)}…</p>}
        </>}
        {ctx.isAdmin && ctx.canEditTimeTracking && <PeriodForm organizationId={org} />}
      </section>
    </main>
  );
}

function DailyFilter({label,name,value,catalog,tr}: {
  label:string;name:string;value?:string;tr:ClockText;
  catalog:{data:{id:string;name:string}[]|null;count:number|null;error:unknown}|null;
}) {
  const options = catalog && !catalog.error && catalog.count === catalog.data?.length ? catalog.data : null;
  const missing = value && !options?.some(option => option.id === value);
  return <label>{label}
    {options === null && value && <input type="hidden" name={name} value={value}/>}
    <select name={name} defaultValue={value ?? ""} disabled={options === null}>
      <option value="">{options === null ? tr("No disponible") : tr("Todos")}</option>
      {missing && <option value={value}>{tr("Selección no disponible")}</option>}
      {options?.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
    </select>
  </label>;
}

function ListCoverage({tr,count,size,unavailable}: {tr:ClockText;count:number|null;size:number;unavailable:boolean}) {
  if (unavailable || count === null) return <p role="alert">{tr("No se pudo comprobar el total de esta lista.")}</p>;
  return size < count ? <p className={s.muted}>{tr("Se muestran {x} de {y} registros.", { x: size, y: count })}</p> : null;
}

function summarize(d: Record<string, unknown>, tr: ClockText, reasons: (codes: string[]) => string) {
  if (typeof d.lateMinutes === "number") return tr("{x} min tarde", { x: d.lateMinutes });
  if (typeof d.unapprovedMinutes === "number") return tr("{x} min sin preaprobación", { x: d.unapprovedMinutes });
  if (typeof d.restMinutes === "number") return tr("{x} h de descanso", { x: Math.round((d.restMinutes as number) / 60 * 10) / 10 });
  if (typeof d.minutes === "number") return `${d.minutes} min`;
  if (Array.isArray(d.reasons)) return reasons(d.reasons as string[]);
  return "";
}

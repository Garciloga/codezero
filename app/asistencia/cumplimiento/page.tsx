import LocalizedServer from "../../components/localization/server";
import {serverTranslator,localeContext} from "../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../lib/localization/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asistenciaContext } from "../../../lib/time-tracking/page-context";
import { mexicanLaborLimits, mexicanWeekLimits, MX_LIMITS_VALIDATION_LABEL, MX_LABOR_LIMIT_SCHEDULE, upcomingMxLimitChange } from "../../../lib/time-tracking/mx-compliance";
import { ComplianceControls } from "./controls";
import s from "../asistencia.module.css";

export const dynamic = "force-dynamic";

export default async function CumplimientoPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const t=await serverTranslator(),{locale}=await localeContext();
  const { empresa } = await searchParams;
  const ctx = await asistenciaContext(empresa);
  if (!ctx || !ctx.canViewTimeTracking) notFound();
  const { supabase, organizationId: org, employeeId, isAdmin, timeZone } = ctx;
  const cutoff = new Date(Date.now() - 35 * 86400000).toISOString().slice(0,10);
  // La consulta del aviso debe terminar antes de usar su id al buscar las aceptaciones.
  const { data: notice } = await supabase.from("tt_mx_attendance_notices")
    .select("id,notice_text,notice_sha256,issued_at").eq("organization_id",org)
    .order("issued_at",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle();
  const [{ data: myAcknowledgements }, { data: exports }, { data: employees }, { data: acknowledgements }, { data: recentCards }, { count: pendingCorrections }, { data: settings }] = await Promise.all([
    employeeId ? supabase.from("tt_mx_attendance_acknowledgements").select("id,notice_id,accepted_at").eq("organization_id",org)
      .eq("employee_id",employeeId).order("accepted_at",{ascending:false}).limit(10) : Promise.resolve({data:[] as { id:string;notice_id:string;accepted_at:string }[]}),
    isAdmin ? supabase.from("tt_mx_inspection_exports").select("id,from_date,to_date,csv_sha256,pdf_sha256,row_count,generated_at")
      .eq("organization_id",org).order("generated_at",{ascending:false}).limit(10) : Promise.resolve({data:[] as {id:string;from_date:string;to_date:string;csv_sha256:string;pdf_sha256:string;row_count:number;generated_at:string}[]}),
    isAdmin ? supabase.from("tt_employees").select("id,active,display_name,employee_number").eq("organization_id",org).eq("active",true) : Promise.resolve({data:[] as {id:string;active:boolean;display_name:string;employee_number:string}[]}),
    isAdmin && notice ? supabase.from("tt_mx_attendance_acknowledgements").select("employee_id,notice_id")
      .eq("organization_id",org).eq("notice_id",notice.id) : Promise.resolve({data:[] as {employee_id:string;notice_id:string}[]}),
    isAdmin ? supabase.from("tt_calculated_timecards").select("employee_id,work_date_local,worked_minutes,status").eq("organization_id",org).gte("work_date_local",cutoff).order("work_date_local",{ascending:false}).limit(1501) : Promise.resolve({data:[] as {employee_id:string;work_date_local:string;worked_minutes:number;status:string}[]}),
    isAdmin ? supabase.from("tt_correction_requests").select("id",{count:"exact",head:true}).eq("organization_id",org).eq("status","PENDING") : Promise.resolve({count:0}),
    isAdmin ? supabase.from("tt_organization_settings").select("week_starts_on").eq("organization_id",org).maybeSingle() : Promise.resolve({data:null as {week_starts_on:number} | null}),
  ]);
  const isAccepted = Boolean(notice && (myAcknowledgements ?? []).some(x=>x.notice_id === notice.id));
  const acceptedIds = new Set((acknowledgements ?? []).map(x=>x.employee_id));
  const acceptedActive = (employees ?? []).filter(e=>acceptedIds.has(e.id)).length;
  const limitNotice = isAdmin ? upcomingMxLimitChange(new Intl.DateTimeFormat("en-CA",{timeZone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())) : null;
  const currentYear = Number(new Intl.DateTimeFormat("en-US",{timeZone,year:"numeric"}).format(new Date()));
  const weekStartsOn = settings?.week_starts_on ?? 1;
  const grouped = new Map<string,{employeeId:string;weekStart:string;minutes:number;review:number}>();
  for (const card of (recentCards ?? [])) {
    const d = new Date(card.work_date_local+"T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() - weekStartsOn + 7) % 7));
    const weekStart = d.toISOString().slice(0,10), key = card.employee_id + "|" + weekStart;
    const row = grouped.get(key) ?? {employeeId:card.employee_id,weekStart,minutes:0,review:0};
    row.minutes += card.worked_minutes ?? 0;
    if (card.status === "NEEDS_REVIEW") row.review++;
    grouped.set(key,row);
  }
  const overLimitWeeks = [...grouped.values()].filter(x=>x.minutes > mexicanWeekLimits(x.weekStart).ordinaryWeeklyMinutes);
  const needsReview = (recentCards ?? []).filter(x=>x.status === "NEEDS_REVIEW").length;
  const partialSample = (recentCards ?? []).length >= 1501;


  return (
    <LocalizedServer><main className={s.page}>
      <section className={s.hero}>
        <p className={s.eyebrow}>Asistencia · <span translate="no">{ctx.organizationName}</span></p>
        <h1>Cumplimiento laboral México</h1>
        <p className={s.lead}>Registros electrónicos, evidencia de acuerdos y preparación de expedientes para inspección. Esta herramienta NO es una certificación de la STPS.</p>
        <p className={s.row} style={{marginTop:12}}>
          <Link className={s.btnGhost} href={"/asistencia?empresa="+org}>Mi asistencia</Link>
          {isAdmin && <Link className={s.btnGhost} href={"/asistencia/configuracion?empresa="+org}>Configurar políticas</Link>}
        </p>
      </section>

      {limitNotice && <section className={s.panel} role="status"><h2>Acción requerida: tarifas y sueldos</h2><p>{limitNotice.message}</p></section>}
      <section className={s.panel}>
        <h2>Calendario legal mexicano</h2>
        <p className={s.muted}>Reducción gradual según la reforma publicada el 1 de mayo de 2026. Los cálculos se hacen según la fecha local de cada turno. Configuraciones empresariales más protectoras se conservan.</p>
        <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Año</th><th>Ordinaria máxima/semana</th><th>Extra con prima doble/semana</th><th>Periodo</th><th>Validación</th></tr></thead>
          <tbody>{MX_LABOR_LIMIT_SCHEDULE.map(({year,validation})=>{const l=mexicanLaborLimits(year+"-07-01"); return <tr key={year}>
            <td>{year}</td><td>{l.ordinaryWeeklyMinutes/60} h</td><td>{l.doubleOvertimeWeeklyMinutes/60} h</td><td>{year===currentYear?"Vigente":"Referencia por fecha"}</td><td>{validation==="PENDING_LABOR_LAWYER_REVIEW"?MX_LIMITS_VALIDATION_LABEL:"Validado"}</td>
          </tr>})}</tbody></table></div>
        <p className={s.muted}>Umbrales {MX_LIMITS_VALIDATION_LABEL}. Fuente: DOF 01/05/2026, artículos 59, 66, 68, 132 fracción XXXIV y transitorios. Las disposiciones generales de la STPS se incorporarán cuando se publiquen.</p>
      </section>

      {isAdmin && <section className={s.panel}>
        <h2>Monitoreo preventivo de asistencia</h2>
        <p className={s.muted}>Señales de los últimos 35 días: no son una determinación jurídica ni una auditoría integral. El periodo semanal respeta el inicio de semana configurado en la empresa.</p>
        <div className={s.grid2}>
          <p><strong>{overLimitWeeks.length}</strong> semanas de empleados con tiempo registrado superior al límite ordinario</p>
          <p><strong>{needsReview}</strong> jornadas que requieren revisión</p>
          <p><strong>{pendingCorrections ?? 0}</strong> solicitudes de corrección pendientes</p>
          <p><strong>{(employees ?? []).length - acceptedActive}</strong> empleados activos sin aceptación del aviso vigente</p>
        </div>
        {partialSample && <p className={s.muted}>La muestra supera 1500 jornadas; los indicadores son parciales. Utiliza el expediente para la revisión completa.</p>}
        {overLimitWeeks.length > 0 && <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>Empleado</th><th>Semana desde</th><th>Registradas</th><th>Máximo ordinario</th></tr></thead>
          <tbody>{overLimitWeeks.slice(0,12).map(x=><tr key={x.employeeId+"-"+x.weekStart}>
            <td translate="no">{(employees ?? []).find(e=>e.id===x.employeeId)?.display_name ?? t("Empleado")}</td>
            <td>{x.weekStart}</td><td>{(x.minutes/60).toFixed(1)} h</td>
            <td>{mexicanWeekLimits(x.weekStart).ordinaryWeeklyMinutes/60} h</td>
          </tr>)}</tbody>
        </table></div>}
      </section>}

      <section className={s.panel}>
        <h2>Aviso y aceptación individual del registro electrónico</h2>
        <p className={s.muted}>La publicación del aviso por la empresa y su aceptación expresa por cada persona quedan en evidencias inmutables. Esto no acredita por sí solo la validez jurídica de todos los acuerdos laborales.</p>
        {notice ? <>
          <p className={s.muted}>Versión: {notice.id} · Publicado: {new Date(notice.issued_at).toLocaleString(LANGUAGE_TAGS[locale],{timeZone})}</p>
          <p className={s.muted}>SHA-256: {notice.notice_sha256}</p>
          <div translate="no" style={{whiteSpace:"pre-wrap"}}>{notice.notice_text}</div>
          {employeeId && <ComplianceControls organizationId={org} noticeId={notice.id} accepted={isAccepted} mode="accept" />}
          {isAdmin && <p className={s.muted}>Aceptaciones del aviso vigente: {acceptedActive} de {(employees ?? []).length} empleados activos. No se genera aceptación automática.</p>}
        </> : <p className={s.empty}>Todavía no se publicó un aviso. El empleado no puede aceptar uno inexistente.</p>}
        {isAdmin && <ComplianceControls organizationId={org} mode="publish" />}
      </section>

      {isAdmin && <section className={s.panel}>
        <h2>Expediente para inspección laboral</h2>
        <p className={s.muted}>Genera un CSV de marcas originales, jornadas calculadas, auditorías y aceptación del aviso vigente. Descarga también un PDF resumen vinculado al SHA-256 del CSV. Las exportaciones se conservan sin modificación.</p>
        <ComplianceControls organizationId={org} mode="export" />
        <h3 style={{marginTop:20}}>Últimos expedientes generados</h3>
        {!exports?.length ? <p className={s.empty}>No hay expedientes generados.</p> : <ul className={s.list}>
          {exports.map(x=><li key={x.id}>
            <div><span className={s.name}>{x.from_date} – {x.to_date}</span>
              <p className={s.muted}>{x.row_count} filas · {new Date(x.generated_at).toLocaleString(LANGUAGE_TAGS[locale],{timeZone})} · SHA-256 {x.csv_sha256.slice(0,16)}…</p>
              <ComplianceControls organizationId={org} mode="retrieve" exportId={x.id}/>
            </div>
          </li>)}
        </ul>}
      </section>}
    </main></LocalizedServer>
  );
}
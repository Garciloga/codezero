import { createHash } from "node:crypto";
import { reportPdf } from "../../../../lib/report-pdf";
import { json, readJson, sha256, ttActor, isUuid } from "../../../../lib/time-tracking/server";
import { mexicanLaborLimits, safeCsv } from "../../../../lib/time-tracking/mx-compliance";
import { inspectMxAttendanceEvidence, inspectMxScheduledShiftCoverage } from "../../../../lib/time-tracking/mx-evidence-integrity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
const PAGE = 500;
const MAX = 20000;
const CSV_HEADERS = [
  "tipo_registro","empleado_numero","empleado_nombre","fecha_local","entrada_utc","salida_utc",
  "tipo_marca","hora_marca_utc","recibida_utc","fuente","estado","correccion_id",
  "minutos_trabajados","minutos_ordinarios","minutos_extra","sha256_origen","referencia","motivo","detalle"
];

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00Z");
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === value;
}

function localDate(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso));
  const p = (type: string) => parts.find(x => x.type === type)?.value ?? "";
  return p("year") + "-" + p("month") + "-" + p("day");
}

async function paged(load: (from: number, to: number) => Promise<{ data: Row[] | null; error: { message: string } | null }>): Promise<Row[]> {
  const rows: Row[] = [];
  for (let n = 0; n <= Math.ceil(MAX / PAGE); n++) {
    const { data, error } = await load(n * PAGE, n * PAGE + PAGE - 1);
    if (error) throw new Error("QUERY_FAILED");
    const chunk = data ?? [];
    if (rows.length + chunk.length > MAX) throw new Error("TOO_MANY_ROWS");
    rows.push(...chunk);
    if (chunk.length < PAGE) return rows;
  }
  throw new Error("TOO_MANY_ROWS");
}

export async function POST(req: Request) {
  const body = await readJson(req, 16000);
  if (!body || !["publish", "accept", "export", "retrieve"].includes(String(body.action))) return json({ error: "INVALID_REQUEST" }, 400);
  const action = body.action as string;
  const actor = await ttActor(req, body.organizationId, { mutating: true, need: action === "accept" ? "member" : "admin", rate: ["tt-mx-compliance-" + action, 12] });
  if ("error" in actor) return actor.error;
  const { admin, org, userId, employeeId } = actor;

  if (action === "retrieve") {
    if (!isUuid(body.exportId)) return json({ error: "INVALID_EXPORT_ID" }, 400);
    const { data: record, error } = await admin.from("tt_mx_inspection_exports")
      .select("id,from_date,to_date,csv_content,csv_sha256,pdf_content_base64,pdf_sha256,row_count")
      .eq("organization_id", org).eq("id", body.exportId).maybeSingle();
    if (error) return json({ error: "RETRIEVE_FAILED" }, 500);
    if (!record) return json({ error: "EXPORT_NOT_FOUND" }, 404);
    if (sha256(record.csv_content) !== record.csv_sha256) return json({ error: "CSV_INTEGRITY_FAILED" }, 409);
    const pdfBytes = Buffer.from(record.pdf_content_base64, "base64");
    if (createHash("sha256").update(pdfBytes).digest("hex") !== record.pdf_sha256) return json({ error: "PDF_INTEGRITY_FAILED" }, 409);
    return json({ exportId: record.id, sha256: record.csv_sha256, pdfSha256: record.pdf_sha256,
      rowCount: record.row_count, csv: record.csv_content, pdfBase64: record.pdf_content_base64,
      filename: "garciloga-registro-electronico-" + record.from_date + "-" + record.to_date + ".csv",
      pdfFilename: "garciloga-inspeccion-resumen-" + record.from_date + "-" + record.to_date + ".pdf" });
  }

  if (action === "publish") {
    const notice = typeof body.noticeText === "string" ? body.noticeText.trim() : "";
    if (notice.length < 50 || notice.length > 8000) return json({ error: "INVALID_NOTICE_LENGTH" }, 400);
    const digest = sha256(notice);
    const { data, error } = await admin.from("tt_mx_attendance_notices").insert({
      organization_id: org, notice_text: notice, notice_sha256: digest, issued_by: userId
    }).select("id,issued_at,notice_sha256").single();
    if (error || !data) return json({ error: "NOTICE_SAVE_FAILED" }, 500);
    return json({ notice: data }, 201);
  }

  if (action === "accept") {
    if (body.affirmed !== true) return json({ error: "EXPLICIT_CONFIRMATION_REQUIRED" }, 400);
    if (!employeeId || !isUuid(body.noticeId)) return json({ error: "EMPLOYEE_OR_NOTICE_REQUIRED" }, 400);
    const [{ data: employee }, { data: latest }] = await Promise.all([
      admin.from("tt_employees").select("id,user_id").eq("id", employeeId).eq("organization_id", org).eq("active", true).maybeSingle(),
      admin.from("tt_mx_attendance_notices").select("id,notice_sha256,issued_at").eq("organization_id", org)
        .order("issued_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle()
    ]);
    if (employee?.user_id !== userId) return json({ error: "EMPLOYEE_NOT_LINKED" }, 403);
    if (!latest || latest.id !== body.noticeId) return json({ error: "NOTICE_REPLACED" }, 409);
    const { data, error } = await admin.from("tt_mx_attendance_acknowledgements").insert({
      organization_id: org, notice_id: latest.id, employee_id: employeeId, accepted_by: userId, notice_sha256: latest.notice_sha256
    }).select("id,accepted_at,notice_sha256").single();
    if (error?.code === "23505") return json({ error: "ALREADY_ACCEPTED" }, 409);
    if (error || !data) return json({ error: "ACCEPTANCE_SAVE_FAILED" }, 500);
    return json({ acknowledgement: data }, 201);
  }

  if (!validDate(body.from) || !validDate(body.to)) return json({ error: "INVALID_DATE" }, 400);
  const from = body.from, to = body.to;
  const days = Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000);
  if (days < 0 || days > 92) return json({ error: "RANGE_MAX_93_DAYS" }, 400);
  const bufferedFrom = new Date(Date.parse(from + "T00:00:00Z") - 2 * 86400000).toISOString();
  const bufferedTo = new Date(Date.parse(to + "T00:00:00Z") + 3 * 86400000).toISOString();
  try {
    const [{ data: settings }, employees, punches, sessions, shifts, cards, audits, notices, acknowledgements, corrections] = await Promise.all([
      admin.from("tt_organization_settings").select("default_timezone").eq("organization_id", org).maybeSingle(),
      paged(async (s,e) => {
        const q = await admin.from("tt_employees").select("id,employee_number,display_name,timezone").eq("organization_id", org).order("id").range(s,e);
        return { data: q.data as Row[] | null, error: q.error };
      }),
      paged(async (s,e) => {
        const q = await admin.from("tt_time_punches_raw")
          .select("id,employee_id,punch_type,recorded_at_utc,received_at_utc,source,verdict,reject_code,correction_request_id,payload_sha256,work_session_id")
          .eq("organization_id", org).gte("recorded_at_utc", bufferedFrom).lt("recorded_at_utc", bufferedTo)
          .order("recorded_at_utc").order("id").range(s,e);
        return { data: q.data as Row[] | null, error: q.error };
      }),
      paged(async (s,e) => {
        const q = await admin.from("tt_work_sessions")
          .select("id,employee_id,scheduled_shift_id,work_date_local,clock_in_utc,clock_out_utc,state,requires_review,hr_review_blocked")
          .eq("organization_id", org).gte("work_date_local", from).lte("work_date_local", to)
          .order("work_date_local").order("id").range(s,e);
        return { data: q.data as Row[] | null, error: q.error };
      }),
      paged(async (s,e) => {
        const q = await admin.from("tt_shifts_scheduled")
          .select("id,employee_id,start_utc,end_utc,status")
          .eq("organization_id", org).gte("start_utc", bufferedFrom).lt("start_utc", bufferedTo)
          .in("status", ["SCHEDULED", "COVERED"]).order("start_utc").order("id").range(s,e);
        return { data: q.data as Row[] | null, error: q.error };
      }),
      paged(async (s,e) => {
        const q = await admin.from("tt_calculated_timecards")
          .select("id,employee_id,work_date_local,effective_start_utc,effective_end_utc,worked_minutes,regular_minutes,overtime_minutes,status")
          .eq("organization_id", org).gte("work_date_local", from).lte("work_date_local", to)
          .order("work_date_local").order("id").range(s,e);
        return { data: q.data as Row[] | null, error: q.error };
      }),
      paged(async (s,e) => {
        const q = await admin.from("tt_punch_audit_logs")
          .select("id,entity,entity_id,action,actor_id,reason_code,created_at_utc")
          .eq("organization_id", org).gte("created_at_utc", bufferedFrom).lt("created_at_utc", bufferedTo)
          .order("created_at_utc").order("id").range(s,e);
        return { data: q.data as Row[] | null, error: q.error };
      }),
      paged(async (s,e) => {
        const q = await admin.from("tt_mx_attendance_notices").select("id,notice_sha256,issued_at")
          .eq("organization_id", org).order("issued_at", { ascending: false }).order("id", { ascending: false }).range(s,e);
        return { data: q.data as Row[] | null, error: q.error };
      }),
      paged(async (s,e) => {
        const q = await admin.from("tt_mx_attendance_acknowledgements")
          .select("id,notice_id,employee_id,accepted_by,accepted_at,notice_sha256")
          .eq("organization_id", org).order("accepted_at", { ascending: false }).order("id", { ascending: false }).range(s,e);
        return { data: q.data as Row[] | null, error: q.error };
      }),
      paged(async (s,e) => {
        const q = await admin.from("tt_correction_requests")
          .select("id,employee_id,requested_type,requested_at_utc,reviewed_at,reason_code,status,requested_by,reviewed_by,created_punch_id")
          .eq("organization_id", org).gte("requested_at_utc", bufferedFrom).lt("requested_at_utc", bufferedTo)
          .order("requested_at_utc").order("id").range(s,e);
        return { data: q.data as Row[] | null, error: q.error };
      }),
    ]);
    const orgTz = settings?.default_timezone || "America/Mexico_City";
    const emp = new Map<string, Row>(employees.map(x => [String(x.id), x]));
    const tzOf = (id: string) => String(emp.get(id)?.timezone || orgTz);
    const info = (id: string) => [String(emp.get(id)?.employee_number ?? ""), String(emp.get(id)?.display_name ?? "")];
    // No confundir un cierre automático/calculado con una salida originalmente registrada.
    // Se analizan sesiones y marcas crudas aceptadas, siempre acotadas a esta organización.
    const modeledSessions = sessions.map(x => ({
        id: String(x.id), employee_id: String(x.employee_id),
        scheduled_shift_id: typeof x.scheduled_shift_id === "string" ? x.scheduled_shift_id : null,
        work_date_local: typeof x.work_date_local === "string" ? x.work_date_local : null,
        clock_in_utc: typeof x.clock_in_utc === "string" ? x.clock_in_utc : null,
        clock_out_utc: typeof x.clock_out_utc === "string" ? x.clock_out_utc : null,
        state: String(x.state ?? ""), requires_review: x.requires_review === true,
        hr_review_blocked: x.hr_review_blocked === true
      }));
    const integrity = inspectMxAttendanceEvidence(
      modeledSessions,
      punches.map(x => ({
        work_session_id: typeof x.work_session_id === "string" ? x.work_session_id : null,
        punch_type: String(x.punch_type ?? ""), verdict: String(x.verdict ?? "")
      }))
    );
    const shiftFindings = inspectMxScheduledShiftCoverage(
      shifts.map(x => ({
        id: String(x.id), employeeId: String(x.employee_id),
        workDateLocal: localDate(String(x.start_utc), tzOf(String(x.employee_id))),
        startUtc: String(x.start_utc), endUtc: String(x.end_utc), status: String(x.status)
      })),
      modeledSessions, new Date().toISOString()
    ).filter(f => f.workDateLocal >= from && f.workDateLocal <= to);
    const rows: (string | number | null)[][] = [CSV_HEADERS];
    rows.push(["MANIFIESTO","","",from,"","","","","","GARCILOGA_MX_STPS_PREPARATORIO","SIN_CERTIFICACION","","","","","","",to,"Versión técnica; sujeto a disposiciones STPS"]);
    for (const p of punches) {
      const id = String(p.employee_id), date = localDate(String(p.recorded_at_utc), tzOf(id));
      if (date < from || date > to) continue;
      const when = String(p.recorded_at_utc);
      rows.push(["MARCA",...info(id),date,p.punch_type === "CLOCK_IN" ? when : "",p.punch_type === "CLOCK_OUT" ? when : "",
        String(p.punch_type),when,String(p.received_at_utc ?? ""),String(p.source ?? ""),String(p.verdict ?? ""),
        String(p.correction_request_id ?? ""),"","","",String(p.payload_sha256 ?? ""),String(p.id),String(p.reject_code ?? ""),String(p.work_session_id ?? "")]);
    }
    for (const c of cards) rows.push(["JORNADA",...info(String(c.employee_id)),String(c.work_date_local),String(c.effective_start_utc ?? ""),
      String(c.effective_end_utc ?? ""),"","","","CALCULO",String(c.status ?? ""),"",Number(c.worked_minutes ?? 0),
      Number(c.regular_minutes ?? 0),Number(c.overtime_minutes ?? 0),"",String(c.id),"",""]);
    for (const a of audits) {
      const date = localDate(String(a.created_at_utc), orgTz);
      if (date < from || date > to) continue;
      rows.push(["AUDITORIA","","",date,"","","",String(a.created_at_utc),"",String(a.action ?? ""),"","",
        "","","","",String(a.entity_id ?? ""),String(a.reason_code ?? ""),String(a.entity ?? "") + " · actor " + String(a.actor_id ?? "")]);
    }
    // Reconstruye la evidencia vigente al cierre del periodo; nunca acredita retrospectivamente un aviso posterior.
    for (const item of corrections) {
      const id = String(item.employee_id), date = localDate(String(item.requested_at_utc),tzOf(id));
      if (date < from || date > to) continue;
      rows.push(["CORRECCION",...info(id),date,"","",String(item.requested_type),String(item.requested_at_utc),
        String(item.reviewed_at ?? ""),"SOLICITUD_CORRECCION",String(item.status ?? ""),String(item.id),
        "","","","",String(item.created_punch_id ?? ""),String(item.reason_code ?? ""),
        "Solicitante: " + String(item.requested_by ?? "") + "; revisor: " + String(item.reviewed_by ?? "")]);
    }
    const latest = notices.find(x => localDate(String(x.issued_at),orgTz) <= to);
    const accepted = new Map<string, Row>(acknowledgements.filter(x => x.notice_id === latest?.id && localDate(String(x.accepted_at),tzOf(String(x.employee_id))) <= to).map(x => [String(x.employee_id), x]));
    for (const e of employees) {
      const a = accepted.get(String(e.id));
      rows.push(["ACEPTACION",...info(String(e.id)),"","","","","",String(a?.accepted_at ?? ""),"AVISO_TRABAJADOR",
        a ? "ACEPTADO" : "SIN_ACEPTACION","","","","",String(a?.notice_sha256 ?? latest?.notice_sha256 ?? ""),
        String(a?.id ?? latest?.id ?? ""),"",a ? "Aceptación expresa, no certificación legal" : "Falta aceptación del aviso vigente"]);
    }
    for (const f of integrity.findings) {
      rows.push(["ALERTA_INTEGRIDAD",...info(f.employeeId),f.workDateLocal,
        "","","","","","VALIDADOR_ASISTENCIA","REVISION_PENDIENTE","",
        "","","","",f.sessionId,f.issues.join("|"),
        "Indicador preventivo: confrontar fichajes originales, correcciones y turno; no sustituye resolución humana"]);
    }
    for (const f of shiftFindings) {
      rows.push(["ALERTA_TURNO",...info(f.employeeId),f.workDateLocal,
        "","","","","","CONCILIACION_TURNO","REVISION_PENDIENTE","",
        "","","","",f.shiftId,f.issue,
        "Turno finalizado sin sesion identificable; verificar vacaciones, incapacidad, cambios de turno y asistencia"]);
    }
    if (rows.length - 1 > MAX) return json({ error: "TOO_MANY_ROWS" }, 413);
    const csv = safeCsv(rows);
    if (Buffer.byteLength(csv,"utf8") > 8_000_000) return json({ error: "EXPORT_TOO_LARGE" }, 413);
    const digest = sha256(csv);
    const limits = mexicanLaborLimits(to);
    const summary = [
      "GARCILOGA | RESUMEN DE REGISTRO ELECTRONICO DE ASISTENCIA",
      "Expediente tecnico preparatorio. NO es certificacion STPS.",
      "Organizacion: " + org,
      "Periodo de registros locales: " + from + " a " + to,
      "Generado UTC: " + new Date().toISOString(),
      "Empleados: " + employees.length + " | Marcas consultadas: " + punches.length + " | Jornadas: " + cards.length,
      "Sesiones revisadas: " + integrity.sessionCount + " | Sesiones con alertas: " + integrity.flaggedSessionCount,
      "Turnos programados sin sesion identificable: " + shiftFindings.length + " (requieren revision; NO determinan infraccion)",
      "Sin entrada original aceptada: " + integrity.issueCounts.NO_ACCEPTED_CLOCK_IN +
        " | Sin salida original aceptada: " + integrity.issueCounts.NO_ACCEPTED_CLOCK_OUT,
      "Autocierres anomalos: " + integrity.issueCounts.AUTO_CLOSED_ANOMALY +
        " | Pendientes revision humana: " + integrity.issueCounts.PENDING_HUMAN_REVIEW,
      "La ausencia de alertas NO demuestra que todos los turnos programados tengan asistencia.",
      "Auditorias: " + audits.length + " | Correcciones: " + corrections.length + " | Aceptaciones: " + accepted.size,
      "Limite ordinario al cierre: " + limits.ordinaryWeeklyMinutes / 60 + " horas semanales",
      "Horas extra con prima doble (tope semanal): " + limits.doubleOvertimeWeeklyMinutes / 60,
      "SHA256 DEL DETALLE CSV:",
      digest,
      "El CSV contiene el detalle original con fechas UTC, decisiones, cambios, identificadores y acuses.",
      "Los datos requieren revision y el alcance de las reglas futuras de la STPS esta pendiente.",
      "No se incluyen datos biometricos, geolocalizacion ni direcciones IP."
    ];
    const pdf = reportPdf(summary);
    const pdfBase64 = pdf.toString("base64");
    const pdfDigest = createHash("sha256").update(pdf).digest("hex");
    const { data: saved, error } = await admin.from("tt_mx_inspection_exports").insert({
      organization_id: org, from_date: from, to_date: to, csv_content: csv,
      csv_sha256: digest, pdf_content_base64: pdfBase64, pdf_sha256: pdfDigest,
      row_count: rows.length - 1, generated_by: userId
    }).select("id,generated_at").single();
    if (error || !saved) return json({ error: "EXPORT_SAVE_FAILED" }, 500);
    return json({ exportId: saved.id, generatedAt: saved.generated_at, sha256: digest,
      filename: "garciloga-registro-electronico-" + from + "-" + to + ".csv", csv,
      pdfFilename: "garciloga-inspeccion-resumen-" + from + "-" + to + ".pdf", pdfBase64, pdfSha256: pdfDigest,
      rowCount: rows.length - 1, integrity: {
        sessionCount: integrity.sessionCount, flaggedSessionCount: integrity.flaggedSessionCount,
        issueCounts: integrity.issueCounts, uncoveredShiftCount: shiftFindings.length
      }, legalLimits: mexicanLaborLimits(to), disclaimer: "Expediente técnico. Requiere revisión legal; no es certificación STPS." });
  } catch (error) {
    return json({ error: error instanceof Error && error.message === "TOO_MANY_ROWS" ? "TOO_MANY_ROWS" : "EXPORT_FAILED" },
      error instanceof Error && error.message === "TOO_MANY_ROWS" ? 413 : 500);
  }
}

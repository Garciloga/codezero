import {ttActor,json,isUuid,readJson,sha256,type TtActor} from "../../../../../../lib/time-tracking/server";
import {loadReportPresence} from "../../../../../../lib/time-tracking/attendance-report-presence";
import {loadAttendanceHistory} from "../../../../../../lib/time-tracking/attendance-history-server";
import {historyCsvRows,parseRange,SIGNOFF_LABEL,type HistorySignoff} from "../../../../../../lib/time-tracking/attendance-history";
import {EXCEPTION_LABEL,PUNCH_LABEL,TT_DEFAULT_TIMEZONE} from "../../../../../../lib/time-tracking/page-context";
import {attendanceXlsx,attendanceDetailPdf,attendanceExportDigest,type AttendancePdfOptions} from "../../../../../../lib/time-tracking/enterprise-export.mjs";
import {loadAttendancePdfBrand} from "../../../../../../lib/time-tracking/attendance-pdf-brand.mjs";
import {csvResponse} from "../../../../../../lib/crm-csv";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const MAX_DOWNLOAD_BYTES=4*1024*1024;

const CARD_STATUS = {
  CALCULATED: "Calculada",
  NEEDS_REVIEW: "Requiere revisión",
  APPROVED: "Aprobada",
} as const;
type Format = "csv" | "xlsx" | "pdf";
const REPORT_LIMITS = { preview: 25, csv: 1000, xlsx: 1000, pdf: 200 } as const;
type Range = { from: string; to: string };

async function download(rows: unknown[][], stem: string, format: Format, dateColumn: number, title: string, details: string[], pdfOptions?: AttendancePdfOptions) {
  if(format==="csv")return csvResponse(rows,stem+".csv");
  const bytes=format==="xlsx"
    ? attendanceXlsx(rows,{dateColumns:[dateColumn]})
    : await attendanceDetailPdf(rows,title,details,pdfOptions);
  if(bytes.length>MAX_DOWNLOAD_BYTES)return json({error:"EXPORT_SIZE_LIMIT"},413);
  return new Response(Uint8Array.from(bytes),{headers:{
    "Content-Type":format==="xlsx"
      ?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"application/pdf",
    "Content-Disposition":'attachment; filename="'+stem+"."+format+'"',
    "Cache-Control":"private, no-store",
    "X-Content-Type-Options":"nosniff",
    "X-Content-SHA256":attendanceExportDigest(bytes),
  }});
}

function pdfSignoffs(signoffs: HistorySignoff[], range: Range, hasRecords: boolean) {
  return signoffs.flatMap(period => {
    const {startsOn,endsOn,status,employeeSignedAt,supervisorApprovedAt}=period;
    const lines=[startsOn+" a "+endsOn+" · "+(SIGNOFF_LABEL[status] ?? status)];
    if (employeeSignedAt && (status==="EMPLOYEE_SIGNED" || status==="SUPERVISOR_APPROVED")) lines.push("Firma de la persona registrada (UTC): "+new Date(employeeSignedAt).toISOString());
    if (supervisorApprovedAt && status==="SUPERVISOR_APPROVED") lines.push("Aprobación de supervisión registrada (UTC): "+new Date(supervisorApprovedAt).toISOString());
    if (!hasRecords || startsOn!==range.from || endsOn!==range.to || period.periodStatus!=="IN_REVIEW") return lines;
    if (status==="NONE" || status==="PENDING") lines.push("Espacio de firma de la persona: _______________________");
    if (status==="EMPLOYEE_SIGNED") lines.push("Espacio de firma de supervisión: _______________________");
    if (status==="NONE" || status==="PENDING" || status==="EMPLOYEE_SIGNED")
      lines.push("Para revisión en papel. Registra la firma o aprobación en Asistencia.");
    return lines;
  });
}

function relation<T>(value: T | T[] | null | undefined): T | undefined {
  return Array.isArray(value) ? value[0] : value ?? undefined;
}

// Match the employee number constraint in PostgreSQL and preserve leading zeros.
const EMPLOYEE_NUMBER = /^[A-Za-z0-9_.-]{1,40}$/;

async function exportOrganization(a: TtActor, range: Range, format: Format | "preview", filters: URLSearchParams) {
  const status = filters.get("status");
  const branch = filters.get("branchId");
  const department = filters.get("departmentId");
  const verifiedBranch = filters.get("verifiedBranchId");
  const employeeNumber = filters.get("employeeNumber");
  const rotationPlanId = filters.get("rotationPlanId");
  const supervisorId = filters.get("supervisorId");
  const teamId = filters.get("teamId");
  const incidents = filters.get("incidents");
  const departmentScope = filters.get("departmentScope") || null;
  if (!a.isAdmin) return json({error:"FORBIDDEN"},403);
  if (status && !Object.hasOwn(CARD_STATUS,status)) return json({error:"INVALID_STATUS"},400);
  if (branch && !isUuid(branch)) return json({error:"INVALID_BRANCH"},400);
  if (department && !isUuid(department)) return json({error:"INVALID_DEPARTMENT"},400);
  if (verifiedBranch && !isUuid(verifiedBranch)) return json({error:"INVALID_VERIFIED_BRANCH"},400);
  if (employeeNumber && !EMPLOYEE_NUMBER.test(employeeNumber)) return json({error:"INVALID_EMPLOYEE_NUMBER"},400);
  if (rotationPlanId && !isUuid(rotationPlanId)) return json({error:"INVALID_ROTATION_PLAN"},400);
  if ([supervisorId,teamId].some(value => value && !isUuid(value))) return json({error:"INVALID_REPORT_FILTER"},400);
  if (incidents && incidents !== "PENDING") return json({error:"INVALID_REPORT_FILTER"},400);
  if (departmentScope && departmentScope !== "historical") return json({error:"INVALID_REPORT_FILTER"},400);
  const historicalDepartment = departmentScope === "historical" && department ? department : null;
  const limit = REPORT_LIMITS[format];
  const shiftJoin = branch || rotationPlanId ? "!inner" : "";
  const columns = `id,work_session_id,employee_id,work_date_local,effective_start_utc,effective_end_utc,worked_minutes,regular_minutes,overtime_minutes,status,
      tt_employees!tt_calculated_timecards_organization_id_employee_id_fkey!inner(employee_number,display_name,
        department:tt_departments!tt_employees_organization_id_department_id_fkey(name)),
      session:tt_work_sessions!tt_calculated_timecards_organization_id_work_session_id_fkey${shiftJoin}(
        shift:tt_shifts_scheduled!tt_work_sessions_organization_id_scheduled_shift_id_fkey${shiftJoin}(
          branch:tt_branches!tt_shifts_scheduled_organization_id_branch_id_fkey(name)))` as const;
  // Bloque 10: departamento que tenía la persona en la fecha de cada tarjeta (transferencias incluidas).
  const departmentScopeQuery = historicalDepartment
    ? a.admin.rpc("tt_report_department_scope",{
      p_organization:a.org,p_from:range.from,p_to:range.to,p_department:historicalDepartment,
      p_supervisor:supervisorId || null,p_team:teamId || null,p_verified_branch:verifiedBranch || null,
      p_pending_incidents:incidents === "PENDING",
    },{count:"exact"}).select(columns) : null;
  const assignmentScope = departmentScopeQuery ?? (supervisorId || teamId || incidents
    ? a.admin.rpc("tt_report_assignment_scope",{
      p_organization:a.org,p_from:range.from,p_to:range.to,p_supervisor:supervisorId || null,
      p_team:teamId || null,p_verified_branch:verifiedBranch || null,
      ...(incidents ? {p_pending_incidents:true} : {}),
    },{count:"exact"}).select(columns) : null);
  let query = assignmentScope ?? (verifiedBranch
    ? a.admin.rpc("tt_report_verified_branch", {
      p_organization:a.org,p_branch:verifiedBranch,p_from:range.from,p_to:range.to,
    }, {count:"exact"}).select(columns)
    : a.admin.from("tt_calculated_timecards").select(columns,{count:"exact"})
      .eq("organization_id",a.org).gte("work_date_local",range.from).lte("work_date_local",range.to));
  if (status) query=query.eq("status",status);
  if (department && !historicalDepartment) query=query.eq("tt_employees.department_id",department);
  if (branch) query=query.eq("session.shift.branch_id",branch);
  if (employeeNumber) query=query.eq("tt_employees.employee_number",employeeNumber);
  if (rotationPlanId) query=query.eq("session.shift.rotation_plan_id",rotationPlanId);
  const {data,count,error} = await query.order("work_date_local").order("id").limit(limit);
  if (error || !Array.isArray(data) || count===null) return json({error:"ATTENDANCE_REPORT_UNAVAILABLE"},503);
  if (data.length!==Math.min(count,limit)) return json({error:"EXPORT_ROW_LIMIT"},413);
  if (format!=="preview" && count>limit) return json({error:"EXPORT_ROW_LIMIT"},413);
  const presence = await loadReportPresence(a,data);
  const atDate = new Map<string,string|null>();
  if (data.length) {
    const {data:history,error:historyError} = await a.admin.rpc("tt_report_departments_at",{p_org:a.org,p_cards:data.map(card=>card.id)});
    if (historyError || !Array.isArray(history)) return json({error:"ATTENDANCE_REPORT_UNAVAILABLE"},503);
    for (const row of history as {card_id:string;department_name:string|null}[]) atDate.set(row.card_id,row.department_name);
  }
  const headers = ["Empleado","Número de empleado","Fecha local","Entrada efectiva UTC","Salida efectiva UTC",
    "Minutos trabajados","Minutos ordinarios","Minutos extra calculados","Estado de la tarjeta","Sucursal del turno","Departamento actual","Departamento en la fecha","Presencia de entrada","Sucursal verificada de entrada",
    "Entrada original UTC","Recepción de entrada UTC","Zona horaria de entrada",
    "Salida original UTC","Recepción de salida UTC","Zona horaria de salida"];
  const rows: (string | number | null)[][] = [];
  for (const card of data) {
    const employee = relation(card.tt_employees);
    const shift = relation(relation(card.session)?.shift);
    const evidence = presence.get(card.work_session_id);
    if (verifiedBranch && evidence?.verifiedBranchId !== verifiedBranch)
      return json({error:"ATTENDANCE_PRESENCE_UNAVAILABLE"},503);
    if (!employee) return json({error:"ATTENDANCE_REPORT_UNAVAILABLE"},503);
    rows.push([employee.display_name,employee.employee_number,card.work_date_local,card.effective_start_utc,
      card.effective_end_utc,card.worked_minutes,card.regular_minutes,card.overtime_minutes,
      CARD_STATUS[card.status as keyof typeof CARD_STATUS] ?? card.status,
      relation(shift?.branch)?.name ?? null,relation(employee.department)?.name ?? null,atDate.get(card.id) ?? null,
      evidence?.status ?? "Sin evidencia vinculada",evidence?.branch ?? null,
      evidence?.entryTimes?.recorded_at_utc ?? null,evidence?.entryTimes?.received_at_utc ?? null,
      evidence?.entryTimes?.iana_timezone ?? null,evidence?.exitTimes?.recorded_at_utc ?? null,
      evidence?.exitTimes?.received_at_utc ?? null,evidence?.exitTimes?.iana_timezone ?? null]);
  }
  if (format==="preview")return json({headers,rows,total:count,limits:{
    csv:REPORT_LIMITS.csv,xlsx:REPORT_LIMITS.xlsx,pdf:REPORT_LIMITS.pdf,
  }});
  const totals = [5,6,7].map(column=>rows.reduce((sum,row)=>sum+Number(row[column] ?? 0),0));
  const brand = format === "pdf" ? await loadAttendancePdfBrand(a.admin,a.org) : undefined;
  return download([headers,...rows],"tarjetas-asistencia-"+range.from+"-"+range.to,format,2,
    "Garciloga | Tarjetas de asistencia",[
      "Periodo: "+range.from+" a "+range.to,
      "Estado: "+(status ? CARD_STATUS[status as keyof typeof CARD_STATUS] : "Todos"),
      ...(historicalDepartment ? ["Departamento: el que tenía la persona en la fecha de cada tarjeta"] : []),
      "Totales (min): "+totals[0]+" trabajados, "+totals[1]+" ordinarios, "+totals[2]+" extra",
      "Generado (UTC): "+new Date().toISOString(),
    ],{brand});
}

const JOB_KIND = "attendance.report";

function ownReportJobs<Columns extends string>(actor: TtActor, columns: Columns) {
  return actor.admin.from("ops_jobs").select(columns)
    .eq("kind",JOB_KIND).eq("created_by",actor.userId).eq("payload->>organizationId",actor.org.toLowerCase());
}

async function downloadReport(req: Request, q: URLSearchParams) {
  const actor = await ttActor(req,q.get("organizationId"),{mutating:false,need:"admin",rate:["attendance-report-download",120]});
  if ("error" in actor) return actor.error;
  const reportId = q.get("reportId");
  if (!isUuid(reportId)) return json({error:"INVALID_REPORT_ID"},400);
  const part = q.get("part");
  if (part !== null && !/^[1-9][0-9]{0,5}$/.test(part)) return json({error:"INVALID_REPORT_PART"},400);
  const {data,error} = await ownReportJobs(actor,"state,result").eq("id",reportId).limit(1);
  if (error || !Array.isArray(data)) return json({error:"ATTENDANCE_REPORT_QUEUE_UNAVAILABLE"},503);
  const job = data[0] as {state: string; result: unknown} | undefined;
  if (!job) return json({error:"NOT_FOUND"},404);
  if (job.state !== "succeeded") return json({error:"ATTENDANCE_REPORT_NOT_READY"},409);
  try {
    const {readAttendanceReportFile} = await import("../../../../../../lib/time-tracking/attendance-archive-download.mjs");
    const file = await readAttendanceReportFile(actor.admin,actor.org.toLowerCase(),reportId.toLowerCase(),job.result,part === null ? null : Number(part));
    if (!file) return json({error:"NOT_FOUND"},404);
    return new Response(Uint8Array.from(file.bytes),{headers:{
      "Content-Type":file.contentType,
      "Content-Disposition":'attachment; filename="'+file.name+'"',
      "Cache-Control":"private, no-store",
      "X-Content-Type-Options":"nosniff",
      "X-Content-SHA256":file.sha256,
    }});
  } catch {
    return json({error:"ATTENDANCE_REPORT_FILE_UNAVAILABLE"},503);
  }
}

async function reportRequests(req: Request, q: URLSearchParams) {
  const actor = await ttActor(req,q.get("organizationId"),{mutating:false,need:"admin",rate:["attendance-report-status",60]});
  if ("error" in actor) return actor.error;
  const reportId = q.get("reportId");
  if (reportId !== null && !isUuid(reportId)) return json({error:"INVALID_REPORT_ID"},400);
  let query = ownReportJobs(actor,"id,state,created_at,finished_at,payload,result");
  if (reportId !== null) query = query.eq("id",reportId);
  const {data,error} = await query.order("created_at",{ascending:false}).order("id",{ascending:false}).limit(reportId ? 1 : 25);
  if (error || !Array.isArray(data)) return json({error:"ATTENDANCE_REPORT_QUEUE_UNAVAILABLE"},503);
  const reports = data.map(({id,state,created_at,finished_at,payload,result}) => ({
    id,state,createdAt:created_at,finishedAt:finished_at,from:payload.from,to:payload.to,format:payload.format,
    ...(isUuid(payload.retryOf) ? {retryOf:payload.retryOf} : {}),
    partCount:state === "succeeded" && Number.isSafeInteger(result?.partCount) ? result.partCount : null,
  }));
  if (reportId !== null) return reports[0] ? json(reports[0]) : json({error:"NOT_FOUND"},404);
  return json({reports});
}

async function enqueueReport(actor: TtActor, dedupe: string, payload: Record<string, unknown>) {
  const {data,error} = await actor.admin.rpc("ops_enqueue",{
    p_kind:JOB_KIND,p_dedupe:JOB_KIND + ":" + sha256(dedupe),p_payload:payload,p_actor:actor.userId,p_max_attempts:3,
  });
  if (error || !isUuid(data)) return json({error:"ATTENDANCE_REPORT_QUEUE_UNAVAILABLE"},503);
  return json({id:data},202);
}

async function retryReport(actor: TtActor, reportId: string | null) {
  if (!isUuid(reportId)) return json({error:"INVALID_REPORT_ID"},400);
  const sourceId = reportId.toLowerCase();
  const {data,error} = await ownReportJobs(actor,"state,payload").eq("id",sourceId).limit(1);
  if (error || !Array.isArray(data)) return json({error:"ATTENDANCE_REPORT_QUEUE_UNAVAILABLE"},503);
  const job = data[0];
  if (!job) return json({error:"NOT_FOUND"},404);
  if (job.state !== "dead") return json({error:"ATTENDANCE_REPORT_NOT_RETRYABLE"},409);

  // A terminal report can have one successor, including when the client loses the response.
  const dedupe = JSON.stringify(["retry",actor.org.toLowerCase(),actor.userId,sourceId]);
  return enqueueReport(actor,dedupe,{...job.payload,retryOf:sourceId});
}

export async function POST(req: Request) {
  const q = new URL(req.url).searchParams;
  const actor = await ttActor(req,q.get("organizationId"),{mutating:true,need:"admin",rate:["attendance-report-request",6]});
  if ("error" in actor) return actor.error;
  if (process.env.GARCILOGA_ATTENDANCE_REPORT_WORKER !== "1") return json({error:"ATTENDANCE_REPORT_QUEUE_UNAVAILABLE"},503);
  if (q.get("action") === "retry") return retryReport(actor,q.get("reportId"));
  const body = await readJson(req,2048);
  const requestKey = req.headers.get("Idempotency-Key");
  const range = parseRange(body?.from,body?.to);
  if (!body || !range || !requestKey || !isUuid(requestKey)) return json({error:"INVALID_REPORT_REQUEST"},400);
  const {format,status,branchId,departmentId,verifiedBranchId,employeeNumber,rotationPlanId,supervisorId,teamId,incidents,departmentScope} = body;
  if (format !== "csv" && format !== "xlsx" && format !== "pdf") return json({error:"INVALID_FORMAT"},400);
  if (status != null && (typeof status !== "string" || !Object.hasOwn(CARD_STATUS,status)))
    return json({error:"INVALID_STATUS"},400);
  if (employeeNumber != null && (typeof employeeNumber !== "string" || !EMPLOYEE_NUMBER.test(employeeNumber)))
    return json({error:"INVALID_EMPLOYEE_NUMBER"},400);
  if (incidents != null && incidents !== "PENDING") return json({error:"INVALID_REPORT_FILTER"},400);
  if (departmentScope != null && departmentScope !== "historical") return json({error:"INVALID_REPORT_FILTER"},400);
  if ([branchId,departmentId,verifiedBranchId,rotationPlanId,supervisorId,teamId].some(value => value != null && !isUuid(value)))
    return json({error:"INVALID_REPORT_FILTER"},400);
  const payload = {organizationId:actor.org.toLowerCase(),...range,format,status:status ?? null,
    branchId:branchId ?? null,departmentId:departmentId ?? null,verifiedBranchId:verifiedBranchId ?? null,
    ...(employeeNumber != null ? {employeeNumber} : {}),...(rotationPlanId != null ? {rotationPlanId} : {}),
    ...(supervisorId != null ? {supervisorId} : {}),...(teamId != null ? {teamId} : {}),...(incidents != null ? {incidents} : {}),
    ...(departmentScope === "historical" && departmentId != null ? {departmentScope} : {})};
  return enqueueReport(actor,JSON.stringify([actor.userId,requestKey.toLowerCase(),payload]),payload);
}

/** Exportación de solo lectura del historial individual o de tarjetas calculadas de la organización. */
export async function GET(req:Request){
  const q=new URL(req.url).searchParams;
  if (q.get("action")==="download") return downloadReport(req,q);
  if (q.get("action")==="requests") return reportRequests(req,q);
  const a=await ttActor(req,q.get("organizationId"),{mutating:false,need:"member",rate:["attendance-history-csv",30]});
  if("error" in a)return a.error;
  const scope=q.get("scope");
  const format=q.get("format") ?? "csv";
  if(format!=="csv" && format!=="xlsx" && format!=="pdf" && !(format==="preview" && scope==="organization"))return json({error:"INVALID_FORMAT"},400);
  const range=parseRange(q.get("desde"),q.get("hasta"));
  if(!range)return json({error:"INVALID_RANGE"},400);
  if(scope!==null && scope!=="organization")return json({error:"INVALID_SCOPE"},400);
  try {
    if(scope==="organization")return await exportOrganization(a,range,format,q);
    if(format==="preview")return json({error:"INVALID_FORMAT"},400);
    const {data:settings,error:settingsError}=await a.admin.from("tt_organization_settings").select("default_timezone")
      .eq("organization_id",a.org).maybeSingle();
    if(settingsError && format!=="csv")return json({error:"ATTENDANCE_SETTINGS_UNAVAILABLE"},503);
    const result=await loadAttendanceHistory(a,q.get("employeeId"),range,
      (settings?.default_timezone as string|undefined)??TT_DEFAULT_TIMEZONE);
    // Misma respuesta para "no existe" y "sin acceso".
    if(result.status==="forbidden")return json({error:"NOT_FOUND"},404);
    if(result.status==="error")return json({error:result.code},
      format!=="csv"&&result.code==="HISTORY_TOO_LARGE"?413:503);
    const rows=historyCsvRows(result.history,result.timeZone,{punch:PUNCH_LABEL,exception:EXCEPTION_LABEL});
    const stem="historial-asistencia-"+range.from+"-"+range.to;
    if(format==="csv")return csvResponse(rows,stem+".csv");
    const {displayName,employeeNumber}=result.employee;
    const {workedMinutes,expectedMinutes,overtimeMinutes}=result.history.summary;
    const reportRows=format==="xlsx"
      ? rows.map((row,index)=>index===0?["Empleado","Número de empleado","Zona horaria",...row]:
        [displayName,employeeNumber,result.timeZone,...row])
      : rows;
    const pdfOptions = format === "pdf" ? {
      brand:await loadAttendancePdfBrand(a.admin,a.org),
      signoffs:pdfSignoffs(result.history.signoffs,range,result.history.days.some(day=>day.timecardStatus!==null)),
    } : undefined;
    return await download(reportRows,stem,format,3,"Garciloga | Historial de asistencia",[
      "Empleado: "+displayName+" ("+employeeNumber+")",
      "Periodo: "+range.from+" a "+range.to,
      "Zona horaria: "+result.timeZone,
      "Generado (UTC): "+new Date().toISOString(),
      "Totales en minutos: "+workedMinutes+" trabajados | "+expectedMinutes+" previstos | "+overtimeMinutes+" extra calculados",
    ],pdfOptions);
  } catch (error) {
    const code=error instanceof Error?error.message:"";
    if(code==="ATTENDANCE_PDF_BRAND_UNAVAILABLE")return json({error:code},503);
    if(code==="ATTENDANCE_PRESENCE_UNAVAILABLE")return json({error:code},503);
    if(code==="EXPORT_PDF_UNSUPPORTED_TEXT")return json({error:code},422);
    if(/^EXPORT_(ROW|COLUMN|CELL|SIZE|PDF_PAGE)_LIMIT$/.test(code))return json({error:code},413);
    console.error("Attendance report rendering failed",error);
    return json({error:"EXPORT_FAILED"},500);
  }
}

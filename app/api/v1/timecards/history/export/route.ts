import {ttActor,json} from "../../../../../../lib/time-tracking/server";
import {loadAttendanceHistory} from "../../../../../../lib/time-tracking/attendance-history-server";
import {historyCsvRows,parseRange} from "../../../../../../lib/time-tracking/attendance-history";
import {EXCEPTION_LABEL,PUNCH_LABEL,TT_DEFAULT_TIMEZONE} from "../../../../../../lib/time-tracking/page-context";
import {attendanceXlsx,attendanceDetailPdf,attendanceExportDigest} from "../../../../../../lib/time-tracking/enterprise-export.mjs";
import {csvResponse} from "../../../../../../lib/crm-csv";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const MAX_DOWNLOAD_BYTES=4*1024*1024;

/** Exportación de solo lectura del historial de UN trabajador, con los mismos permisos que la pantalla. */
export async function GET(req:Request){
  const q=new URL(req.url).searchParams;
  const a=await ttActor(req,q.get("organizationId"),{mutating:false,need:"member",rate:["attendance-history-csv",30]});
  if("error" in a)return a.error;
  const format=q.get("format") ?? "csv";
  if(format!=="csv" && format!=="xlsx" && format!=="pdf")return json({error:"INVALID_FORMAT"},400);
  const range=parseRange(q.get("desde"),q.get("hasta"));
  if(!range)return json({error:"INVALID_RANGE"},400);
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
  const filename="historial-asistencia-"+range.from+"-"+range.to+"."+format;
  if(format==="csv")return csvResponse(rows,filename);
  try {
    const {displayName,employeeNumber}=result.employee;
    const {workedMinutes,expectedMinutes,overtimeMinutes}=result.history.summary;
    const bytes=format==="xlsx"
      ? attendanceXlsx(rows.map((row,index)=>index===0?["Empleado","Número de empleado","Zona horaria",...row]:
        [displayName,employeeNumber,result.timeZone,...row]),{dateColumns:[3]})
      : attendanceDetailPdf(rows,"Garciloga | Historial de asistencia",[
        "Empleado: "+displayName+" ("+employeeNumber+")",
        "Periodo: "+range.from+" a "+range.to,
        "Zona horaria: "+result.timeZone,
        "Generado (UTC): "+new Date().toISOString(),
        "Totales en minutos: "+workedMinutes+" trabajados | "+expectedMinutes+" previstos | "+overtimeMinutes+" extra calculados",
      ]);
    if(bytes.length>MAX_DOWNLOAD_BYTES)return json({error:"EXPORT_SIZE_LIMIT"},413);
    return new Response(Uint8Array.from(bytes),{headers:{
      "Content-Type":format==="xlsx"
        ?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"application/pdf",
      "Content-Disposition":'attachment; filename="'+filename+'"',
      "Cache-Control":"private, no-store",
      "X-Content-Type-Options":"nosniff",
      "X-Content-SHA256":attendanceExportDigest(bytes),
    }});
  } catch (error) {
    const code=error instanceof Error?error.message:"";
    if(code==="EXPORT_PDF_UNSUPPORTED_TEXT")return json({error:code},422);
    if(/^EXPORT_(ROW|COLUMN|CELL|SIZE|PDF_PAGE)_LIMIT$/.test(code))return json({error:code},413);
    console.error("Attendance report rendering failed",error);
    return json({error:"EXPORT_FAILED"},500);
  }
}

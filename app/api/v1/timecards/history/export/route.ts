import {ttActor,json} from "../../../../../../lib/time-tracking/server";
import {loadAttendanceHistory} from "../../../../../../lib/time-tracking/attendance-history-server";
import {historyCsvRows,parseRange} from "../../../../../../lib/time-tracking/attendance-history";
import {EXCEPTION_LABEL,PUNCH_LABEL,TT_DEFAULT_TIMEZONE} from "../../../../../../lib/time-tracking/page-context";
import {csvResponse} from "../../../../../../lib/crm-csv";
export const dynamic="force-dynamic";
export const runtime="nodejs";

/** CSV de solo lectura del historial de UN trabajador, con los mismos permisos que la pantalla. */
export async function GET(req:Request){
  const q=new URL(req.url).searchParams;
  const a=await ttActor(req,q.get("organizationId"),{mutating:false,need:"member",rate:["attendance-history-csv",30]});
  if("error" in a)return a.error;
  const range=parseRange(q.get("desde"),q.get("hasta"));
  if(!range)return json({error:"INVALID_RANGE"},400);
  const {data:settings}=await a.admin.from("tt_organization_settings").select("default_timezone")
    .eq("organization_id",a.org).maybeSingle();
  const result=await loadAttendanceHistory(a,q.get("employeeId"),range,
    (settings?.default_timezone as string|undefined)??TT_DEFAULT_TIMEZONE);
  // Misma respuesta para "no existe" y "sin acceso".
  if(result.status==="forbidden")return json({error:"NOT_FOUND"},404);
  if(result.status==="error")return json({error:result.code},503);
  return csvResponse(historyCsvRows(result.history,result.timeZone,{punch:PUNCH_LABEL,exception:EXCEPTION_LABEL}),
    "historial-asistencia-"+range.from+"-"+range.to+".csv");
}

import "server-only";
import {createAdminSupabase} from "../admin";
import {dateInZone} from "../leave/engine";
import {weekStartOf,type TtActor} from "./server";
import {mexicanWeekLimits} from "./mx-compliance";

type Admin=ReturnType<typeof createAdminSupabase>;
export type OvertimeMetric={
 employeeId:string; name:string; confirmedMinutes:number; plannedMinutes:number;
 projectedMinutes:number; limitMinutes:number; percent:number;
 level:"OK"|"NEAR"|"EXCEEDED";
};
/** Columna añadida por la migración 20261113090000: si aún no existe se usa el calendario legal. */
export const isMissingColumn=(e:{code?:string;message?:string}|null)=>
 !!e&&(e.code==="42703"||e.code==="PGRST204"||e.code==="PGRST200"||/weekly_overtime_limit_source/.test(e.message??""));
async function loadApprovalConfig(admin:Admin,org:string){
 const full=await admin.from("tt_approval_settings")
  .select("weekly_overtime_limit_minutes,weekly_overtime_limit_source,warning_percent")
  .eq("organization_id",org).maybeSingle();
 if(!isMissingColumn(full.error))return full;
 return admin.from("tt_approval_settings").select("weekly_overtime_limit_minutes,warning_percent")
  .eq("organization_id",org).maybeSingle();
}
/**
 * Horas confirmadas desde tarjetas, y planeadas desde autorizaciones que
 * todavía no tienen tarjeta en esa fecha. Nunca tratar planes como horas pagadas.
 */
export async function loadOvertimeMetrics(actor: Pick<TtActor,"admin"|"org"|"isAdmin"|"userId">,timezone:string):Promise<{
 weekStart:string;weekEnd:string;warningPercent:number;limitMinutes:number;items:OvertimeMetric[];
 alerts:OvertimeMetric[];
}>{
 const {admin,org}=actor;
 const now=dateInZone(new Date().toISOString(),timezone);
 const {data:orgSettings,error:orgError}=await admin.from("tt_organization_settings")
  .select("week_starts_on").eq("organization_id",org).maybeSingle();
 if(orgError)throw new Error("OVERTIME_WEEK_CONFIG_UNAVAILABLE");
 const start=weekStartOf(now,Number(orgSettings?.week_starts_on??1));
 const end=new Date(Date.parse(start+"T00:00:00Z")+7*86400000).toISOString().slice(0,10);
 let employeeQuery=admin.from("tt_employees").select("id,display_name",{count:"exact"}).eq("organization_id",org).eq("active",true);
 const maxDirectReports=200;
 if(!actor.isAdmin){
  const {data:members,count,error}=await admin.from("organization_memberships").select("user_id",{count:"exact"})
   .eq("organization_id",org).eq("reports_to",actor.userId).eq("active",true).limit(maxDirectReports);
  if(error||!members||count!==members.length)throw new Error("OVERTIME_SCOPE_UNAVAILABLE");
  const users=[...new Set([actor.userId,...members.map(member=>member.user_id)])];
  employeeQuery=employeeQuery.in("user_id",users);
 }
 const [{data:cfg,error:configError},{data:employees,count:employeeCount,error:empError}]=await Promise.all([
  loadApprovalConfig(admin,org),employeeQuery.limit(actor.isAdmin?2000:maxDirectReports+1),
 ]);
 if(configError||empError||!employees||employeeCount!==employees.length)
  throw new Error("OVERTIME_METRICS_UNAVAILABLE");
 let cardQuery=admin.from("tt_calculated_timecards").select("employee_id,work_date_local,overtime_minutes",{count:"exact"})
  .eq("organization_id",org).gte("work_date_local",start).lt("work_date_local",end);
 let plannedQuery=admin.from("tt_overtime_requests").select("employee_id,work_date_local,requested_minutes",{count:"exact"})
  .eq("organization_id",org).eq("status","APPROVED").gte("work_date_local",start).lt("work_date_local",end);
 if(!actor.isAdmin && employees.length){
  const ids=employees.map(employee=>employee.id);
  cardQuery=cardQuery.in("employee_id",ids);
  plannedQuery=plannedQuery.in("employee_id",ids);
 }
 const [{data:cards,count:cardCount,error:cardError},{data:planned,count:plannedCount,error:plannedError}]=employees.length
  ? await Promise.all([cardQuery.limit(10000),plannedQuery.limit(10000)])
  : [{data:[],count:0,error:null},{data:[],count:0,error:null}];
 if(cardError||plannedError||!cards||!planned||cardCount!==cards.length||plannedCount!==planned.length)
  throw new Error("OVERTIME_METRICS_UNAVAILABLE");
 // Tope legal vigente según las fechas de la semana (semanas que cruzan el 1 de enero usan el valor más protector).
 const legal=mexicanWeekLimits(start).doubleOvertimeWeeklyMinutes;
 const override=Number(cfg?.weekly_overtime_limit_minutes??legal);
 const limitMinutes=(cfg as {weekly_overtime_limit_source?:string}|null)?.weekly_overtime_limit_source==="ORG_OVERRIDE"?(override===0?0:Math.min(override,legal)):legal;
 const warningPercent=Number(cfg?.warning_percent??80);
 const sums=new Map<string,number>(),logged=new Set<string>(),future=new Map<string,number>();
 for(const c of cards??[]){
  sums.set(c.employee_id,(sums.get(c.employee_id)??0)+Math.max(0,Number(c.overtime_minutes??0)));
  logged.add(c.employee_id+":"+c.work_date_local);
 }
 for(const p of planned??[]){
  if(logged.has(p.employee_id+":"+p.work_date_local))continue;
  future.set(p.employee_id,(future.get(p.employee_id)??0)+Number(p.requested_minutes??0));
 }
 const items:OvertimeMetric[]=(employees??[]).map((e):OvertimeMetric=>{
  const confirmedMinutes=sums.get(e.id)??0,plannedMinutes=future.get(e.id)??0;
  const projectedMinutes=confirmedMinutes+plannedMinutes;
  const percent=limitMinutes>0?Math.round(100*projectedMinutes/limitMinutes):0;
  return {employeeId:e.id,name:e.display_name,confirmedMinutes,plannedMinutes,projectedMinutes,
   limitMinutes,percent,level:limitMinutes===0?"OK":projectedMinutes>=limitMinutes?"EXCEEDED":
    projectedMinutes*100>=limitMinutes*warningPercent?"NEAR":"OK"};
 }).sort((a,b)=>b.projectedMinutes-a.projectedMinutes||a.name.localeCompare(b.name));
 return {weekStart:start,weekEnd:end,warningPercent,limitMinutes,items,
  alerts:items.filter(x=>x.level!=="OK")};
}

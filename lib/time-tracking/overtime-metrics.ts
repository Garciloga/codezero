import "server-only";
import {createAdminSupabase} from "../admin";
import {dateInZone} from "../leave/engine";
import {weekStartOf} from "./server";

type Admin=ReturnType<typeof createAdminSupabase>;
const METRICS_PAGE_SIZE=500;
/** Bound memory/work and reject incomplete reads. Counts are requested only on
 * the first page; UUID cursors avoid growing offsets and repeated rows. */
async function readMetricRows<T extends {id:string}>(
 fetchPage:(after:string|null,first:boolean)=>PromiseLike<{data:T[]|null;error:unknown;count:number|null}>,
 maximum:number,
){
 const rows:T[]=[];let after:string|null=null,total:number|null=null;
 while(true){
  const result=await fetchPage(after,total===null);
  if(result.error||!result.data)return {data:null,error:result.error??new Error("OVERTIME_METRICS_UNAVAILABLE")};
  if(total===null){
   const count=result.count;
   if(typeof count!=="number"||!Number.isInteger(count)||count<0||count>=maximum)
    return {data:null,error:new Error("OVERTIME_METRICS_UNAVAILABLE")};
   total=count;
  }
  const page=result.data;
  if(rows.length+page.length>total||page.length>METRICS_PAGE_SIZE||
    page.some((row,index)=>typeof row.id!=="string"||!row.id||
      (index>0?row.id<=page[index-1].id:after!==null&&row.id<=after)))
   return {data:null,error:new Error("OVERTIME_METRICS_UNAVAILABLE")};
  rows.push(...page);
  if(rows.length===total)return {data:rows,error:null};
  if(!page.length)return {data:null,error:new Error("OVERTIME_METRICS_UNAVAILABLE")};
  after=page[page.length-1].id;
 }
}
export type OvertimeMetric={
 employeeId:string; name:string; confirmedMinutes:number; plannedMinutes:number;
 projectedMinutes:number; limitMinutes:number; percent:number;
 level:"OK"|"NEAR"|"EXCEEDED";
};
/**
 * Horas confirmadas desde tarjetas, y planeadas desde autorizaciones que
 * todavía no tienen tarjeta en esa fecha. Nunca tratar planes como horas pagadas.
 */
export async function loadOvertimeMetrics(admin:Admin,org:string,timezone:string):Promise<{
 weekStart:string;weekEnd:string;warningPercent:number;limitMinutes:number;items:OvertimeMetric[];
 alerts:OvertimeMetric[];
}>{
 const now=dateInZone(new Date().toISOString(),timezone);
 const {data:orgSettings,error:orgError}=await admin.from("tt_organization_settings")
  .select("week_starts_on").eq("organization_id",org).maybeSingle();
 if(orgError)throw new Error("OVERTIME_WEEK_CONFIG_UNAVAILABLE");
 const start=weekStartOf(now,Number(orgSettings?.week_starts_on??1));
 const end=new Date(Date.parse(start+"T00:00:00Z")+7*86400000).toISOString().slice(0,10);
 const [{data:cfg,error:configError},{data:employees,error:empError},
        {data:cards,error:cardError},{data:planned,error:plannedError}]=await Promise.all([
  admin.from("tt_approval_settings").select("weekly_overtime_limit_minutes,warning_percent")
    .eq("organization_id",org).maybeSingle(),
  readMetricRows((after,first)=>{
   let q=admin.from("tt_employees").select("id,display_name",first?{count:"exact"}:{})
    .eq("organization_id",org).eq("active",true).order("id").limit(METRICS_PAGE_SIZE);
   if(after!==null)q=q.gt("id",after);return q;
  },2000),
  readMetricRows((after,first)=>{
   let q=admin.from("tt_calculated_timecards").select("id,employee_id,work_date_local,overtime_minutes",first?{count:"exact"}:{})
    .eq("organization_id",org).gte("work_date_local",start).lt("work_date_local",end)
    .order("id").limit(METRICS_PAGE_SIZE);
   if(after!==null)q=q.gt("id",after);return q;
  },10000),
  readMetricRows((after,first)=>{
   let q=admin.from("tt_overtime_requests").select("id,employee_id,work_date_local,requested_minutes",first?{count:"exact"}:{})
    .eq("organization_id",org).eq("status","APPROVED")
    .gte("work_date_local",start).lt("work_date_local",end).order("id").limit(METRICS_PAGE_SIZE);
   if(after!==null)q=q.gt("id",after);return q;
  },10000),
 ]);
 if(configError||empError||cardError||plannedError||
    (employees?.length??0)>=2000||(cards?.length??0)>=10000||(planned?.length??0)>=10000)
   throw new Error("OVERTIME_METRICS_UNAVAILABLE");
 const limitMinutes=Number(cfg?.weekly_overtime_limit_minutes??540);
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

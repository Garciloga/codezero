import "server-only";
import {createAdminSupabase} from "../admin";
import {readEmploymentGuard} from "../hr/employment-window-server";
import {lastCoveredDayInMonth} from "../hr/employment-dates";
import {cycleForDate,proratedFixedUnits,validateCycleSetting,type CycleSetting,type LeaveCycle} from "./cycles";
import {isoDate} from "../hr/employee-contracts";
import {readTimeTrackingRows,TIME_TRACKING_PAGE_SIZE} from "../time-tracking/paged-rows";
type Admin=ReturnType<typeof createAdminSupabase>;
function readCycleRows<T>(
 fetchPage:(after:string|null,first:boolean)=>PromiseLike<{data:T[]|null;error:unknown;count:number|null}>,
 maximum:number,cursor:(row:T)=>unknown,
){
 return readTimeTrackingRows(async(after,first)=>{
  const result=await fetchPage(after,first);
  if(!result.error&&first&&typeof result.count==="number"&&result.count>maximum)
   return {...result,data:null,error:new Error("CYCLE_HISTORY_TOO_LARGE")};
  return result;
 },{maximum:maximum+1,cursor,errorCode:"CYCLE_LEDGER_UNAVAILABLE"});
}
const MONTH=/^\d{4}-(0[1-9]|1[0-2])$/;
const monthEnd=(month:string)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
export type LeaveCycleSummary={
 selectedMonth:string;hireDate:string|null;policyId:string|null;policyName:string|null;
 unavailableReason:string|null;cycle:LeaveCycle|null;
 ledger:{accrued:number;taken:number;carryover:number;adjustments:number;pending:number;available:number};
 projection:{units:number;unit:"DAYS"|"HOURS"}|null;
 policyTimeline:Array<{policyId:string;name:string;start:string;end:string|null}>;
};
const zero=()=>({accrued:0,taken:0,carryover:0,adjustments:0,pending:0,available:0});
const round=(value:number)=>Math.round(value*10000)/10000;
export async function loadLeaveCycleSummary(args:{
 admin:Admin;org:string;employeeId:string;month:string;today:string;policyId?:string|null
}):Promise<LeaveCycleSummary>{
 const {admin,org,employeeId,today}=args;
 if(!MONTH.test(args.month)||!isoDate(today)||args.month>today.slice(0,7))
  throw Error("INVALID_CYCLE_MONTH");
 const initial={selectedMonth:args.month,hireDate:null,policyId:null,policyName:null,
  unavailableReason:null,cycle:null,ledger:zero(),projection:null,policyTimeline:[]} as LeaveCycleSummary;
 const {data:employee,error:employeeError}=await admin.from("tt_employees")
  .select("id,user_id,hired_on,terminated_on").eq("organization_id",org).eq("id",employeeId).maybeSingle();
 if(employeeError||!employee)throw Error("EMPLOYEE_UNAVAILABLE");
 const guard=await readEmploymentGuard(admin,org,employee);
 initial.hireDate=guard.firstStart;
 if(!guard.firstStart)return {...initial,unavailableReason:"HIRE_DATE_REQUIRED"};
 // Al consultar el mes de terminación o una brecha entre contratos no se
 // exige que el empleado siga activo en el último día del mes.
 const asOf=lastCoveredDayInMonth(args.month,today,guard.windows);
 if(today<guard.firstStart||monthEnd(args.month)<guard.firstStart)
   return {...initial,unavailableReason:"BEFORE_HIRE"};
 if(!asOf)return {...initial,unavailableReason:"OUTSIDE_CONTRACT"};
 const window=guard.windows.find(w=>w.start<=asOf&&(!w.end||w.end>=asOf))??null;
 const {data:assignments,error:assignmentError}=await admin.from("employee_time_off_policy_assignments")
  .select("policy_id,effective_from,effective_to")
  .eq("tenant_id",org).eq("employee_id",employeeId)
  .order("effective_from",{ascending:false}).limit(200);
 if(assignmentError)throw Error("POLICY_ASSIGNMENTS_UNAVAILABLE");
 const ids=[...new Set((assignments??[]).map(a=>a.policy_id))];
 if(!ids.length)return {...initial,unavailableReason:"NO_POLICIES"};
 const {data:policies,error:policyError}=await admin.from("time_off_policies")
  .select("id,name,policy_config").eq("tenant_id",org).in("id",ids);
 if(policyError)throw Error("POLICY_UNAVAILABLE");
 const byId=new Map((policies??[]).map(p=>[p.id,p]));
 initial.policyTimeline=(assignments??[]).map(a=>({
  policyId:a.policy_id,name:byId.get(a.policy_id)?.name??"Política anterior",
  start:a.effective_from,end:a.effective_to
 }));
 const active=(assignments??[]).find(a=>a.effective_from<=asOf &&
   (!a.effective_to||a.effective_to>=asOf) &&
   (!args.policyId||a.policy_id===args.policyId));
 if(!active)return {...initial,unavailableReason:"NO_POLICY_IN_PERIOD"};
 const policy=byId.get(active.policy_id);
 if(!policy)throw Error("POLICY_NOT_FOUND");
 initial.policyId=policy.id;initial.policyName=policy.name;
 const config=policy.policy_config as Record<string,unknown>|null;
 const accrual=(config?.accrual_and_tenure??{}) as Record<string,unknown>;
 const explicit=config?.allowance_cycle;
 let setting:CycleSetting;
 try{
  setting=explicit?validateCycleSetting(explicit):{
    basis:accrual.frequency==="ANNUAL_ANNIVERSARY"?"CONTRACT":"CALENDAR",
    startMonth:1,durationMonths:12
  };
 }catch{throw Error("INVALID_POLICY_CYCLE");}
 const cycle=cycleForDate(asOf,guard.firstStart,setting,active.effective_from,window?.end??null);
 if(!cycle)return {...initial,unavailableReason:"NO_CYCLE"};
 cycle.visibleTo=[cycle.visibleTo,active.effective_to??"9999-12-31",asOf].sort()[0];
 initial.cycle=cycle;
 const unitConfig=(config?.unit_settings??{}) as Record<string,unknown>;
 const unit=unitConfig.tracking_unit==="HOURS"?"HOURS":"DAYS";
 const fixed=(config?.allowance_cycle??{}) as Record<string,unknown>;
 if(typeof fixed.fixedUnits==="number"&&Number.isFinite(fixed.fixedUnits)&&fixed.fixedUnits>=0){
  initial.projection={units:proratedFixedUnits(fixed.fixedUnits,cycle,fixed.prorationMethod==="MONTHS"?"MONTHS":"DAYS"),unit};
 }
 const [{data:buckets,error:bucketError},{data:entries,error:ledgerError}]=await Promise.all([
  readCycleRows((after,first)=>{
   let q=admin.from("employee_accrual_buckets")
    .select("id,effective_from,expires_at,cycle_label",first?{count:"exact"}:{})
    .eq("tenant_id",org).eq("employee_id",employeeId).eq("policy_id",policy.id)
    .lte("effective_from",cycle.visibleTo).order("id").limit(TIME_TRACKING_PAGE_SIZE);
   if(after!==null)q=q.gt("id",after);return q;
  },1000,row=>row.id),
  readCycleRows((after,first)=>{
   let q=admin.from("leave_ledger_entries")
    .select("id,bucket_id,effective_date,transaction_type,units_delta",first?{count:"exact"}:{})
    .eq("tenant_id",org).eq("employee_id",employeeId).eq("policy_id",policy.id)
    .lte("effective_date",cycle.visibleTo).order("effective_date",{ascending:true}).order("id")
    .limit(TIME_TRACKING_PAGE_SIZE);
   if(after!==null){
    const [date,id]=after.split(":");
    q=q.or(`effective_date.gt.${date},and(effective_date.eq.${date},id.gt.${id})`);
   }
   return q;
  },2500,row=>`${row.effective_date}:${row.id}`)
 ]);
 if([bucketError,ledgerError].some(error=>error instanceof Error&&error.message==="CYCLE_HISTORY_TOO_LARGE"))
  throw Error("CYCLE_HISTORY_TOO_LARGE");
 if(bucketError||ledgerError||!buckets||!entries)throw Error("CYCLE_LEDGER_UNAVAILABLE");
 if(buckets.length>1000||entries.length>2500)throw Error("CYCLE_HISTORY_TOO_LARGE");
 const allowedBucket=new Set(buckets.filter(b=>b.cycle_label!=="__SYSTEM_CLEARING__" &&
   b.effective_from<=cycle.visibleTo &&(!b.expires_at||b.expires_at>=cycle.visibleTo)).map(b=>b.id));
 const balances=new Map<string,number>();
 for(const entry of entries){
  if(!allowedBucket.has(entry.bucket_id))continue;
  const units=Number(entry.units_delta);
  if(!Number.isFinite(units))throw Error("INVALID_LEDGER_UNITS");
  balances.set(entry.bucket_id,round((balances.get(entry.bucket_id)??0)+units));
  if(entry.effective_date<cycle.visibleFrom)continue;
  switch(entry.transaction_type){
   case "ACCRUAL_GRANT":initial.ledger.accrued+=units;break;
   case "TAKEN_DEDUCTION":initial.ledger.taken+=Math.max(0,-units);break;
   case "CARRYOVER_IN":initial.ledger.carryover+=units;break;
   case "MANUAL_ADJUSTMENT":initial.ledger.adjustments+=units;break;
   case "PENDING_HOLD":initial.ledger.pending+=Math.max(0,-units);break;
  }
 }
 initial.ledger.available=round([...balances.values()].reduce((n,v)=>n+v,0));
 for(const k of ["accrued","taken","carryover","adjustments","pending"] as const)
  initial.ledger[k]=round(initial.ledger[k]);
 return initial;
}

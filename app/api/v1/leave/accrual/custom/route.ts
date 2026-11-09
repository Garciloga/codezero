import { createHash } from "node:crypto";
import { ttActor, readJson, json, isUuid } from "../../../../../../lib/time-tracking/server";
import { dateInZone } from "../../../../../../lib/leave/engine";
import { planPolicyGrants, type AccrualPolicy } from "../../../../../../lib/leave/custom-accrual";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const MAX_BATCH = 100;
function uuidFromKey(value: string) {
  const h = createHash("md5").update(value).digest("hex");
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20,32)}`;
}
function err(code:string,status=409) { return json({error:code},status); }
type Assignment={id:string;employee_id:string;policy_id:string;effective_from:string;effective_to:string|null};
type Employee={id:string;hired_on:string|null;timezone:string|null;branch_id:string|null;active:boolean};
type Policy={id:string;category:string;jurisdiction_code:string;is_paid:boolean;is_active:boolean;
  policy_config:Record<string,any>};

/** Explicit, admin-only, idempotent batch; never a background cron and never alters payroll. */
export async function POST(req:Request) {
  const body=await readJson(req,4096);
  if(!body) return err("INVALID_JSON",400);
  const actor=await ttActor(req,body.organizationId,{
    mutating:true,need:"admin",rate:["leave-custom-accrual",10]
  });
  if("error" in actor) return actor.error;
  const limit=body.limit===undefined?50:Number(body.limit);
  const backfillDays=body.backfillDays===undefined?30:Number(body.backfillDays);
  if(!Number.isInteger(limit)||limit<1||limit>MAX_BATCH||
    !Number.isInteger(backfillDays)||backfillDays<0||backfillDays>366||
    (body.afterAssignment!==undefined&&body.afterAssignment!==null&&!isUuid(body.afterAssignment)))
    return err("INVALID_ACCRUAL_BATCH",400);
  const db=actor.admin, org=actor.org;
  let assignmentQuery=db.from("employee_time_off_policy_assignments")
    .select("id,employee_id,policy_id,effective_from,effective_to")
    .eq("tenant_id",org).order("id",{ascending:true}).limit(limit);
  if(body.afterAssignment) assignmentQuery=assignmentQuery.gt("id",body.afterAssignment);
  const {data:records,error:assignmentError}=await assignmentQuery;
  if(assignmentError) return err("LEAVE_ASSIGNMENTS_UNAVAILABLE",503);
  const assignments=(records??[]) as Assignment[];
  if(assignments.length===0) return json({result:{scanned:0,planned:0,granted:0,unchanged:0,
    nextCursor:null,errors:[] as string[]}});
  const employeeIds=[...new Set(assignments.map(a=>a.employee_id))];
  const policyIds=[...new Set(assignments.map(a=>a.policy_id))];
  const [{data:employees,error:employeeError},{data:policies,error:policyError},
    {data:orgSettings,error:settingsError}]=await Promise.all([
      db.from("tt_employees").select("id,hired_on,timezone,branch_id,active")
        .eq("organization_id",org).in("id",employeeIds),
      db.from("time_off_policies").select("id,category,jurisdiction_code,is_paid,is_active,policy_config")
        .eq("tenant_id",org).in("id",policyIds),
      db.from("tt_organization_settings").select("default_timezone").eq("organization_id",org).maybeSingle()
    ]);
  if(employeeError||policyError||settingsError) return err("LEAVE_ACCRUAL_INPUT_UNAVAILABLE",503);
  const employeeMap=new Map<string,Employee>((employees??[]).map(e=>[e.id,e]));
  const policyMap=new Map<string,Policy>((policies??[]).map(p=>[p.id,p]));
  const branchIds=[...new Set((employees??[]).map(e=>e.branch_id).filter((id):id is string=>!!id))];
  const branchResult=branchIds.length?await db.from("tt_branches")
    .select("id,timezone").eq("organization_id",org).in("id",branchIds):{data:[],error:null};
  if(branchResult.error) return err("LEAVE_ACCRUAL_BRANCH_UNAVAILABLE",503);
  const branchMap=new Map<string,string>((branchResult.data??[]).map(b=>[b.id,b.timezone]));
  const result={scanned:0,planned:0,granted:0,unchanged:0,
    nextCursor:assignments.length===limit?assignments.at(-1)!.id:null as string|null,
    errors:[] as string[]};
  for(const assignment of assignments){
    result.scanned++;
    const employee=employeeMap.get(assignment.employee_id), policy=policyMap.get(assignment.policy_id);
    if(!employee?.active || !employee.hired_on || !policy?.is_active) {result.unchanged++;continue;}
    const cfg=policy.policy_config, unit=cfg?.unit_settings, ac=cfg?.accrual_and_tenure;
    if(!unit||!ac || !Array.isArray(ac.tenure_tiers)) {result.errors.push("INCOMPLETE_POLICY:"+policy.id);continue;}
    if(ac.frequency==="HOURLY_WORKED") {
      result.errors.push("HOURLY_ACCRUAL_REQUIRES_CERTIFIED_TIMECARDS:"+policy.id);continue;
    }
    const zone=employee.timezone || (employee.branch_id?branchMap.get(employee.branch_id):null) ||
      orgSettings?.default_timezone || "UTC";
    let asOf:string;
    try{asOf=dateInZone(new Date().toISOString(),zone);}
    catch{result.errors.push("INVALID_EMPLOYEE_TIMEZONE:"+employee.id);continue;}
    const accrualPolicy:AccrualPolicy={
      category:policy.category,jurisdictionCode:policy.jurisdiction_code,
      isPaid:policy.is_paid,unit:unit.tracking_unit==="HOURS"?"HOURS":"DAYS",
      standardHoursPerDay:Number(unit.standard_hours_per_day??8),
      frequency:ac.frequency,
      tenureTiers:ac.tenure_tiers,
      neverExpire:cfg.carryover_and_expiration?.never_expire_accrued_balance===true,
      expiryMonths:Number(cfg.carryover_and_expiration?.expire_statutory_after_months??0),
      waitingDays:Number(ac.waiting_period_days_from_hire??0),
      accrueDuringWaiting:ac.accrue_during_waiting_period!==false,
      prorateFirstYear:ac.prorate_first_year===true
    };
    let planned:ReturnType<typeof planPolicyGrants>;
    try{planned=planPolicyGrants({hiredOn:employee.hired_on,effectiveFrom:assignment.effective_from,
      effectiveTo:assignment.effective_to,asOf,backfillDays,policy:accrualPolicy});}
    catch{result.errors.push("INVALID_EMPLOYEE_POLICY:"+assignment.id);continue;}
    result.planned+=planned.length;
    for(const item of planned) {
      let quantity=item.units, cycle=item.cycle;
      if(item.mxAnniversary){
        const {data:bucket,error:bucketError}=await db.from("employee_accrual_buckets")
          .select("id").eq("tenant_id",org).eq("employee_id",employee.id)
          .eq("policy_id",policy.id).eq("cycle_label",cycle).eq("effective_from",item.date).maybeSingle();
        if(bucketError){result.errors.push("BUCKET_LOOKUP_FAILED:"+assignment.id);continue;}
        if(bucket) {
          const {data:entries,error:entryError}=await db.from("leave_ledger_entries")
            .select("units_delta").eq("tenant_id",org).eq("employee_id",employee.id)
            .eq("policy_id",policy.id).eq("bucket_id",bucket.id)
            .eq("transaction_type","ACCRUAL_GRANT");
          if(entryError){result.errors.push("LEDGER_LOOKUP_FAILED:"+assignment.id);continue;}
          const already=(entries??[]).reduce((sum,e)=>sum+Math.max(0,Number(e.units_delta)),0);
          quantity=Math.round((quantity-already)*10000)/10000;
          if(quantity<=0) {result.unchanged++;continue;}
          cycle=`MX-PLUS-${item.date}-Y${item.cycle.split("-Y").at(-1)}`;
        }
      }
      // The grant RPC rejects a future PostgreSQL calendar date; in eastern
      // timezones a local anniversary may start before UTC reaches that day.
      if(item.date>new Date().toISOString().slice(0,10)){result.unchanged++;continue;}
      if(item.expiresAt && item.expiresAt<asOf) {result.unchanged++;continue;}
      // Read-only check before the RPC: retries must report existing credits
      // as unchanged, not claim they were created again.
      const {data:cycleBucket,error:cycleError}=await db.from("employee_accrual_buckets")
        .select("id,expires_at").eq("tenant_id",org).eq("employee_id",employee.id)
        .eq("policy_id",policy.id).eq("cycle_label",cycle)
        .eq("effective_from",item.date).maybeSingle();
      if(cycleError){result.errors.push("CYCLE_LOOKUP_FAILED:"+assignment.id);continue;}
      if(cycleBucket){
        const {data:credits,error:creditError}=await db.from("leave_ledger_entries")
          .select("units_delta").eq("tenant_id",org).eq("employee_id",employee.id)
          .eq("policy_id",policy.id).eq("bucket_id",cycleBucket.id)
          .eq("transaction_type","ACCRUAL_GRANT");
        if(creditError){result.errors.push("CYCLE_LEDGER_LOOKUP_FAILED:"+assignment.id);continue;}
        const credited=Math.round((credits??[]).reduce((sum,e)=>
          sum+Math.max(0,Number(e.units_delta)),0)*10000)/10000;
        if(credited!==quantity||cycleBucket.expires_at!==item.expiresAt){
          result.errors.push("EXISTING_CYCLE_TERMS_DIFFER:"+assignment.id+":"+item.date);
        }else result.unchanged++;
        continue;
      }
      const idempotency=uuidFromKey(`leave-policy-v2:${org}:${employee.id}:${policy.id}:${cycle}`);
      const {error}=await db.rpc("leave_grant_bucket",{
        p_tenant:org,p_employee:employee.id,p_policy:policy.id,p_actor:actor.userId,
        p_idempotency:idempotency,p_cycle_label:cycle,p_units:quantity,
        p_effective:item.date,p_expires:item.expiresAt,p_type:"ACCRUAL_GRANT"
      });
      if(error) result.errors.push("GRANT_FAILED:"+assignment.id+":"+item.date);
      else result.granted++;
    }
  }
  return json({result},result.errors.length?207:200);
}

import { ttActor, readJson, json } from "../../../../../lib/time-tracking/server";
import { validateCustomLeavePolicy } from "../../../../../lib/leave/policy-customization";
export const dynamic="force-dynamic";export const runtime="nodejs";
const categories=new Set(["VACATION_STATUTORY","PERSONAL_PTO","SICK_LEAVE_COMPANY","SICK_LEAVE_SOCIAL_SECURITY","MATERNITY_PATERNITY","BEREAVEMENT","UNPAID_LEAVE","COMP_TIME_USED","JURY_DUTY_CIVIC"]);
export async function GET(req:Request) {
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{mutating:false,need:"member",rate:["leave-policies",120]});
 if ("error" in a) return a.error;
 const {data,error}=await a.admin.from("time_off_policies").select("id,name,category,jurisdiction_code,is_paid,is_active,policy_config")
  .eq("tenant_id",a.org).eq("is_active",true).order("name").limit(100);
 if (error) return json({error:"LEAVE_POLICY_READ_FAILED"},503);
 // Self-service must show only policies actually assigned to the employee.
 // HR admins without an employee record can still read the policy catalog.
 if (a.isAdmin && new URL(req.url).searchParams.get("catalog")==="all") return json({policies:data??[]});
 if (!a.employeeId) return json({policies:a.isAdmin?(data??[]):[]});
 const {data:grants,error:grantError}=await a.admin.from("employee_time_off_policy_assignments")
  .select("policy_id,effective_from,effective_to")
  .eq("tenant_id",a.org).eq("employee_id",a.employeeId)
  .or("effective_to.is.null,effective_to.gte." + new Date().toISOString().slice(0,10));
 if (grantError) return json({error:"LEAVE_ASSIGNMENT_LOOKUP_FAILED"},503);
 const visible=new Set((grants??[]).map(g=>g.policy_id));
 return json({policies:(data??[]).filter(p=>visible.has(p.id))});
}
export async function POST(req:Request) {
 const b=await readJson(req,32_768);
 if (!b) return json({error:"INVALID_JSON"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"admin",rate:["leave-policies-create",15]});
 if ("error" in a) return a.error;
 if (typeof b.name!=="string"||b.name.length<3||b.name.length>150
  ||!categories.has(String(b.category))
  ||typeof b.jurisdictionCode!=="string"||!/^[A-Z_]{2,15}$/.test(b.jurisdictionCode))
  return json({error:"INVALID_POLICY"},400);
 const data:Record<string,unknown>={tenant_id:a.org,name:b.name,category:b.category,jurisdiction_code:b.jurisdictionCode,is_paid:b.isPaid!==false};
 if (b.policyConfig!==undefined) {
   if (!b.policyConfig||typeof b.policyConfig!=="object"||Array.isArray(b.policyConfig))return json({error:"INVALID_POLICY_CONFIG"},400);
   const cfg=b.policyConfig as Record<string,unknown>;
   if (!cfg.unit_settings||!cfg.accrual_and_tenure||!cfg.carryover_and_expiration||!cfg.payroll_and_compliance)
      return json({error:"INCOMPLETE_POLICY_CONFIG"},400);
   if (b.jurisdictionCode==="US_CA"&&b.isPaid!==false&&["VACATION_STATUTORY","PERSONAL_PTO"].includes(String(b.category))
       &&(cfg.carryover_and_expiration as Record<string,unknown>).never_expire_accrued_balance!==true)
      return json({error:"CALIFORNIA_VESTED_PTO_CANNOT_EXPIRE"},400);
   // Preset metadata must never bypass strict v2 validation.
   if (cfg.absence_type!==undefined&&cfg.editor_version!==2)
     return json({error:"INVALID_ABSENCE_TYPE_VERSION"},400);
   // Version 2 policies are authored in the visual tenant policy builder. Validate
   // the entire rule set server-side, including Mexican statutory minima.
   if (cfg.editor_version===2) {
     const errors=validateCustomLeavePolicy({
       category:String(b.category),jurisdictionCode:String(b.jurisdictionCode),
       isPaid:b.isPaid!==false,policyConfig:cfg
     });
     if (errors.length) return json({error:"INVALID_CUSTOM_POLICY",details:errors.slice(0,10)},400);
   }
   data.policy_config=cfg;
 } else if (b.jurisdictionCode==="US_CA"&&b.isPaid!==false&&["VACATION_STATUTORY","PERSONAL_PTO"].includes(String(b.category))) {
   return json({error:"CALIFORNIA_REQUIRES_EXPLICIT_NO_EXPIRY_CONFIG"},400);
 }
 const {data:created,error}=await a.admin.from("time_off_policies").insert(data).select("id,name,category,jurisdiction_code").single();
 return error?json({error:"LEAVE_POLICY_CREATE_FAILED"},409):json({policy:created},201);
}

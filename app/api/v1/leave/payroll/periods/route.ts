// Payroll is intentionally outside Garciloga's current product offering.
function leavePayrollDisabled(){ return true; }
import {ttActor,json} from "../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";

/** Only open reviewable payroll periods, never actual payroll exports. */
export async function GET(req:Request){
 // Product decision: payroll is not offered. Keep internal implementation dormant.
 if(leavePayrollDisabled()) return json({error:"MODULE_NOT_OFFERED"},404);

 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{
  mutating:false,need:"admin",rate:["leave-payroll-periods",100]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.from("tt_payroll_periods")
  .select("id,starts_on,ends_on,status,branch_id")
  .eq("organization_id",a.org).in("status",["OPEN","IN_REVIEW"])
  .order("starts_on",{ascending:false}).limit(50);
 return error?json({error:"LEAVE_PAYROLL_PERIODS_UNAVAILABLE"},503):
  json({periods:data??[]});
}

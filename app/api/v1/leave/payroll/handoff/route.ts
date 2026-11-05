// Payroll is intentionally outside Garciloga's current product offering.
function leavePayrollDisabled(){ return true; }
import {ttActor,json} from "../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";

/**
 * Payroll integration staging ONLY. No currency, wages, payable minutes,
 * deductions or external payroll changes are returned/performed here.
 */
export async function GET(req:Request){
 // Product decision: payroll is not offered. Keep internal implementation dormant.
 if(leavePayrollDisabled()) return json({error:"MODULE_NOT_OFFERED"},404);

 const query=new URL(req.url).searchParams;
 const a=await ttActor(req,query.get("organizationId"),{
   mutating:false,need:"admin",rate:["leave-payroll-handoff-read",100]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_list_payroll_handoff_candidates",{
   p_tenant:a.org,p_actor:a.userId,p_limit:100
 });
 return error?json({error:"LEAVE_PAYROLL_HANDOFF_UNAVAILABLE"},503):
  json({draftOnly:true,payrollAuthorized:false,payableMinutes:null,
   amountCents:null,deductionsCents:null,candidates:data??[]});
}

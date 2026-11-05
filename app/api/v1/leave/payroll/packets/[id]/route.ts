// Payroll is intentionally outside Garciloga's current product offering.
function leavePayrollDisabled(){ return true; }
import {ttActor,isUuid,json} from "../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";

/** HR-only immutable original manifest; requires explicit viewing before UI review. */
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 // Product decision: payroll is not offered. Keep internal implementation dormant.
 if(leavePayrollDisabled()) return json({error:"MODULE_NOT_OFFERED"},404);

 const {id}=await params;
 const organizationId=new URL(req.url).searchParams.get("organizationId");
 if(!isUuid(id))return json({error:"INVALID_PACKET_ID"},400);
 const a=await ttActor(req,organizationId,{
   mutating:false,need:"admin",rate:["leave-payroll-packet-detail",100]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.from("leave_payroll_packets")
   .select("id,period_id,prepared_by_actor_id,manifest,manifest_sha256,created_at,packet_sequence")
   .eq("tenant_id",a.org).eq("id",id).maybeSingle();
 if(error)return json({error:"LEAVE_PACKET_DETAIL_UNAVAILABLE"},503);
 if(!data)return json({error:"NOT_FOUND"},404);
 return json({packet:data,payrollAuthorized:false,payableMinutes:null,
  amountCents:null,deductionsCents:null});
}

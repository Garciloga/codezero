import {ttActor,readJson,isUuid,json} from "../../../../../../../lib/time-tracking/server";
import {prepareLeave,submitLeave} from "../../../../../../../lib/leave/server";
import {dateInZone} from "../../../../../../../lib/leave/engine";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 const body=await readJson(req,4096);
 if(!body||!isUuid(id))return json({error:"INVALID_FUTURE_ID"},400);
 const a=await ttActor(req,body.organizationId,{
  mutating:true,need:"member",rate:["leave-future-convert",20]});
 if("error" in a)return a.error;
 const {data:reservation,error:readError}=await a.admin.from("leave_future_reservations")
  .select("id,employee_id,policy_id,requested_start,requested_end,requested_units,projected_grant_date,status,converted_request_id,idempotency_key,reason")
  .eq("tenant_id",a.org).eq("id",id).maybeSingle();
 if(readError||!reservation)return json({error:"NOT_FOUND"},404);
 if(reservation.employee_id!==a.employeeId)return json({error:"FORBIDDEN"},403);
 if(reservation.status==="CONVERTED")return json({
  status:"CONVERTED",requestId:reservation.converted_request_id,replayed:true
 });
 if(reservation.status!=="WAITING_ACCRUAL")return json({error:"FUTURE_INTENT_NOT_ACTIVE"},409);
 const {data:employee,error:employeeError}=await a.admin.from("tt_employees")
  .select("timezone").eq("organization_id",a.org).eq("id",a.employeeId).maybeSingle();
 if(employeeError||!employee)return json({error:"EMPLOYEE_UNAVAILABLE"},503);
 const today=dateInZone(new Date().toISOString(),employee.timezone??"UTC");
 if(today<reservation.projected_grant_date)return json({error:"FUTURE_ACCRUAL_NOT_MATURED"},409);
 const submission={
  organizationId:a.org,policyId:reservation.policy_id,
  startDate:reservation.requested_start,endDate:reservation.requested_end,
  startDayPortion:"FULL_DAY",endDayPortion:"FULL_DAY",
  reason:reservation.reason,idempotencyKey:reservation.idempotency_key
 };
 try{
  const preflight=await prepareLeave(a,submission);
  if(Math.abs(preflight.net.netUnits-Number(reservation.requested_units))>0.00001)
   return json({error:"FUTURE_INTENT_SCHEDULE_CHANGED_REQUIRES_REVIEW"},409);
  const result=await submitLeave(a,submission);
  const {data:linked,error:linkError}=await a.admin.rpc("leave_link_matured_future_reservation",{
   p_tenant:a.org,p_reservation:id,p_actor:a.userId,p_request:result.requestId
  });
  if(linkError)return json({error:"FUTURE_CONVERSION_LINK_FAILED",detail:linkError.message.slice(0,160)},409);
  return json({status:"CONVERTED",requestId:linked});
 }catch(e){return json({error:(e as Error).message.split(":")[0]},409);}
}

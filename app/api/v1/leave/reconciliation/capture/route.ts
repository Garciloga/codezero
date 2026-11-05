import {ttActor,readJson,isUuid,json} from "../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";

/** Append-only evidence capture; cannot approve payroll, modify punches or post leave grants. */
export async function POST(req:Request){
 const body=await readJson(req,4096);
 if(!body||!isUuid(body.shiftId))return json({error:"INVALID_SHIFT"},400);
 const a=await ttActor(req,body.organizationId,{
   mutating:true,need:"admin",rate:["leave-reconciliation-capture",40]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_capture_shift_reconciliation",{
   p_tenant:a.org,p_shift:body.shiftId,p_actor:a.userId
 });
 return error?json({
   error:"LEAVE_RECONCILIATION_CAPTURE_FAILED",detail:error.message.slice(0,160)
 },409):json({receipt:data});
}

export async function GET(req:Request){
 const u=new URL(req.url);
 const a=await ttActor(req,u.searchParams.get("organizationId"),{
   mutating:false,need:"admin",rate:["leave-reconciliation-history",100]
 });
 if("error" in a)return a.error;
 const shiftId=u.searchParams.get("shiftId");
 if(!isUuid(shiftId))return json({error:"INVALID_SHIFT"},400);
 const {data,error}=await a.admin.from("leave_shift_reconciliation_runs")
   .select("id,shift_id,employee_id,source_hash,capture_sequence,schema_version,state,scheduled_minutes,approved_leave_minutes,presence_minutes,uncovered_minutes,has_overlap,has_leave_work_collision,unresolved_breaks,created_by_actor_id,created_at")
   .eq("tenant_id",a.org).eq("shift_id",shiftId)
   .order("capture_sequence",{ascending:false}).limit(40);
 if(error)return json({error:"LEAVE_RECONCILIATION_HISTORY_UNAVAILABLE"},503);
 if(!data?.length)return json({history:[]});
 const ids=data.map(r=>r.id);
 const {data:decisions,error:decisionError}=await a.admin
  .from("leave_reconciliation_hr_decisions")
  .select("id,reconciliation_id,decision,reason,actor_id,created_at")
  .eq("tenant_id",a.org).in("reconciliation_id",ids);
 if(decisionError)return json({error:"LEAVE_RECONCILIATION_REVIEWS_UNAVAILABLE"},503);
 const byId=new Map((decisions??[]).map(r=>[r.reconciliation_id,r]));
 return json({history:data.map(r=>({...r,hrReview:byId.get(r.id)??null}))});
}

import {ttActor,json} from "../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";

export async function GET(req:Request){
  const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),
    {mutating:false,need:"manager",rate:["leave-team",100]});
  if("error" in a)return a.error;
  // SQL scopes the inbox to the currently authorized manager/HR actor.
  // Reassigned steps use immutable effective-assignee events, never stale snapshots.
  const {data:stages,error:stagesError}=await a.admin.rpc("leave_list_actionable_approval_steps",{
    t:a.org,a:a.userId,max_rows:200
  });
  if(stagesError)return json({error:"LEAVE_APPROVAL_INBOX_UNAVAILABLE"},503);
  if(!stages?.length)return json({requests:[]});
  const ids=[...new Set(stages.map(s=>s.requestId))];
  const {data:requests,error:reqError}=await a.admin.from("leave_requests")
    .select("id,employee_id,policy_id,start_date,end_date,net_deductible_units,status,team_concurrency_warning_triggered,created_at")
    .eq("tenant_id",a.org).eq("status","PENDING_APPROVAL").in("id",ids);
  if(reqError)return json({error:"LEAVE_APPROVAL_INBOX_UNAVAILABLE"},503);
  const employeeIds=[...new Set((requests??[]).map(r=>r.employee_id))];
  const {data:employees,error:employeesError}=employeeIds.length
    ?await a.admin.from("tt_employees").select("id,display_name")
      .eq("organization_id",a.org).in("id",employeeIds)
    :{data:[],error:null};
  if(employeesError)return json({error:"LEAVE_EMPLOYEE_DIRECTORY_UNAVAILABLE"},503);
  const names=new Map((employees??[]).map(e=>[e.id,e.display_name]));
  const byId=new Map((requests??[]).map(r=>[r.id,r]));
  return json({requests:stages.flatMap(stage=>{
    const r=byId.get(stage.requestId);
    if(!r||r.employee_id===a.employeeId)return [];
    return [{...r,approvalStage:stage.stage,approvalRole:stage.role,
      employeeName:names.get(r.employee_id)??"Empleado"}];
  })});
}

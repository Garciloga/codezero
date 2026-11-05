import {ttActor,json} from "../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";

export async function GET(req:Request){
  const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),
    {mutating:false,need:"manager",rate:["leave-team",100]});
  if("error" in a)return a.error;
  let query=a.admin.from("leave_approval_steps")
    .select("id,request_id,stage_number,approver_role,approver_actor_id,created_at")
    .eq("tenant_id",a.org).eq("status","PENDING")
    .order("created_at",{ascending:true}).limit(200);
  query=a.isAdmin?query.or("approver_role.eq.HR_ADMIN,approver_actor_id.eq."+a.userId)
    :query.eq("approver_role","DIRECT_MANAGER").eq("approver_actor_id",a.userId);
  const {data:stages,error:stagesError}=await query;
  if(stagesError)return json({error:"LEAVE_APPROVAL_INBOX_UNAVAILABLE"},503);
  if(!stages?.length)return json({requests:[]});
  const ids=[...new Set(stages.map(s=>s.request_id))];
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
    const r=byId.get(stage.request_id);
    if(!r||r.employee_id===a.employeeId)return [];
    return [{...r,approvalStage:stage.stage_number,approvalRole:stage.approver_role,
      employeeName:names.get(r.employee_id)??"Empleado"}];
  })});
}

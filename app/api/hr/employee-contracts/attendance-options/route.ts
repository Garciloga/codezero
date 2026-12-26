import {companyContext} from "../../../../../lib/company-server";
import {createAdminSupabase} from "../../../../../lib/admin";
import {isUuid} from "../../../../../lib/workspace-sandbox";
import {consumeRateLimit} from "../../../../../lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";

function out(value:unknown,status=200){
 return Response.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
}

/** Opciones existentes y verificables antes de aplicar un ajuste retroactivo. */
export async function GET(req:Request){
 const params=new URL(req.url).searchParams;
 const org=params.get("organizationId")??"";
 const employeeUserId=params.get("employeeUserId")??"";
 const contractId=params.get("contractId")??"";
 const caseId=params.get("caseId")??"";
 const proposalId=params.get("proposalId")??"";
 if(![org,employeeUserId,contractId,caseId,proposalId].every(isUuid))
   return out({error:"INVALID_REQUEST"},400);
 const session=await companyContext(org);
 if(!session||session.membership.role!=="owner")return out({error:"FORBIDDEN"},403);
 try{
   const limit=await consumeRateLimit("hr-attendance-options:"+org+":"+session.user.id,20,60);
   if(!limit.allowed)return out({error:"RATE_LIMITED"},429);
 }catch{return out({error:"RATE_LIMIT_UNAVAILABLE"},503);}

 const admin=createAdminSupabase();
 const {data:caseRow,error:caseError}=await admin.from("hr_contract_reconciliation_cases")
   .select("id,requested_by").eq("organization_id",org)
   .eq("contract_id",contractId).eq("employee_user_id",employeeUserId)
   .eq("id",caseId).eq("status","OPEN").maybeSingle();
 if(caseError)return out({error:"CASE_UNAVAILABLE"},503);
 if(!caseRow)return out({error:"NOT_FOUND"},404);
 const {data:proposal,error:proposalError}=await admin.from("hr_contract_compensation_proposals")
   .select("id,employee_id,attendance_date,proposed_by,delta_minutes")
   .eq("organization_id",org).eq("case_id",caseId).eq("id",proposalId)
   .eq("kind","ATTENDANCE_MINUTES").maybeSingle();
 if(proposalError)return out({error:"PROPOSAL_UNAVAILABLE"},503);
 if(!proposal||session.user.id===proposal.proposed_by||session.user.id===caseRow.requested_by)
   return out({error:"FORBIDDEN"},403);
 const {data:approval,error:approvalError}=await admin.from("hr_contract_compensation_authorizations")
   .select("decision,decided_by").eq("organization_id",org)
   .eq("proposal_id",proposalId).maybeSingle();
 if(approvalError)return out({error:"AUTHORIZATION_UNAVAILABLE"},503);
 if(!approval||approval.decision!=="APPROVE"||approval.decided_by!==session.user.id)
   return out({status:"APPROVAL_REQUIRED"});
 const {data:applied,error:appliedError}=await admin.from("hr_contract_attendance_compensation_applications")
   .select("id").eq("organization_id",org).eq("proposal_id",proposalId).maybeSingle();
 if(appliedError)return out({error:"APPLICATION_UNAVAILABLE"},503);
 if(applied)return out({status:"ALREADY_APPLIED"});

 const {data:employee,error:employeeError}=await admin.from("tt_employees")
   .select("id,branch_id,active").eq("organization_id",org)
   .eq("user_id",employeeUserId).eq("id",proposal.employee_id).maybeSingle();
 if(employeeError)return out({error:"EMPLOYEE_UNAVAILABLE"},503);
 if(!employee?.active)return out({status:"EMPLOYEE_INACTIVE"});
 const {data:cards,error:cardError}=await admin.from("tt_calculated_timecards")
   .select("id,period_id").eq("organization_id",org)
   .eq("employee_id",employee.id).eq("work_date_local",proposal.attendance_date)
   .limit(3);
 if(cardError)return out({error:"CARDS_UNAVAILABLE"},503);
 if((cards??[]).length!==1||!cards?.[0]?.period_id)
   return out({status:"UNIQUE_SOURCE_CARD_REQUIRED"});
 const card=cards[0];
 const {data:origin,error:originError}=await admin.from("tt_payroll_periods")
   .select("id,status,ends_on").eq("organization_id",org)
   .eq("id",card.period_id).maybeSingle();
 if(originError)return out({error:"ORIGIN_UNAVAILABLE"},503);
 if(!origin||!["LOCKED","EXPORTED"].includes(origin.status))
   return out({status:"ORIGINAL_PERIOD_NOT_LOCKED"});
 const [buckets,periods]=await Promise.all([
   admin.from("tt_timecard_pay_buckets").select("bucket,minutes")
     .eq("organization_id",org).eq("timecard_id",card.id).gt("minutes",0),
   admin.from("tt_payroll_periods").select("id,branch_id,starts_on,ends_on,status")
     .eq("organization_id",org).eq("status","OPEN").gt("starts_on",origin.ends_on)
     .limit(100)
 ]);
 if(buckets.error||periods.error)return out({error:"OPTIONS_UNAVAILABLE"},503);
 const today=new Date().toISOString().slice(0,10);
 const targetPeriods=(periods.data??[]).filter(p=>
   p.starts_on<=today&&p.ends_on>=today&&
   (p.branch_id===null||p.branch_id===employee.branch_id))
   .map(p=>({id:p.id,startsOn:p.starts_on,endsOn:p.ends_on}));
 const categories=[...new Set((buckets.data??[]).map(b=>b.bucket))];
 return out({status:categories.length&&targetPeriods.length?"READY":"NO_ELIGIBLE_OPTIONS",
   originalDay:proposal.attendance_date,originalPeriodId:origin.id,
   deltaMinutes:proposal.delta_minutes,categories,targetPeriods});
}

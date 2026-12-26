import {randomUUID,createHash} from "node:crypto";
import {NextResponse} from "next/server";
import {createAdminSupabase} from "../../../../lib/admin";
import {companyContext} from "../../../../lib/company-server";
import {isTrustedBrowserRequest} from "../../../../lib/security";
import {isUuid} from "../../../../lib/workspace-sandbox";
import {parseContractInput,isoDate} from "../../../../lib/hr/employee-contracts";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const BUCKET="hr-employee-contracts";
const PDF="application/pdf";
const DOCX="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const LIMIT=10*1024*1024;
const dateUpper=(d:string|null)=>d??"9999-12-31";
function back(req:Request,org:string,userId:string,result:string){
  const target=new URL("/teams/"+encodeURIComponent(org)+"/person/"+encodeURIComponent(userId)+"/contracts",req.url);
  target.searchParams.set("result",result);
  return NextResponse.redirect(target,303);
}
function termsRow(contractId:string,org:string,versionNo:number,by:string,
  p:ReturnType<typeof parseContractInput>){
  return {organization_id:org,contract_id:contractId,version_no:versionNo,effective_date:p.effectiveDate,
    change_type:p.changeType,job_title:p.jobTitle,job_level:p.jobLevel,department:p.department,
    legal_entity:p.legalEntity,work_location:p.workLocation,working_hours_per_week:p.hoursPerWeek,
    working_days:p.workingDays,probation_ends_on:p.probationEndsOn,
    compensation_amount:p.compensationAmount,compensation_currency:p.compensationCurrency,
    compensation_frequency:p.compensationFrequency,notes:p.notes,created_by:by};
}
export async function POST(req:Request){
  if(!isTrustedBrowserRequest(req))return Response.json({error:"INVALID_ORIGIN"},{status:403});
  const url=new URL(req.url), org=url.searchParams.get("organizationId")||"";
  if(!isUuid(org))return Response.json({error:"NOT_FOUND"},{status:404});
  const session=await companyContext(org);
  if(!session||!session.manager)return Response.json({error:"FORBIDDEN"},{status:403});
  const data=await req.formData().catch(()=>null);
  if(!data)return Response.json({error:"INVALID_FORM"},{status:400});
  const userId=String(data.get("employee_user_id")||"");
  if(!isUuid(userId))return Response.json({error:"INVALID_EMPLOYEE"},{status:400});
  const admin=createAdminSupabase();
  const {data:member,error:memberError}=await admin.from("organization_memberships")
    .select("user_id").eq("organization_id",org).eq("user_id",userId).maybeSingle();
  if(memberError||!member)return Response.json({error:"NOT_FOUND"},{status:404});
  const action=String(data.get("action")||"");
  if(!["create","conditions","upload","correct_start","preview_start","resolve_case","capture_case","review_action","propose_adjustment","authorize_compensation","post_leave_compensation","post_attendance_compensation","document_exception"].includes(action))return back(req,org,userId,"invalid");

  try{
    if(action==="create"){
      const input=parseContractInput(data,"create");
      const {data:prior,error:priorError}=await admin.from("hr_employee_contracts")
        .select("started_on,ended_on").eq("organization_id",org).eq("user_id",userId);
      if(priorError)throw Error("CONTRACTS_UNAVAILABLE");
      // Dos contratos consecutivos sí, dos contratos simultáneos nunca.
      if((prior??[]).some(c=>c.started_on<=dateUpper(input.endDate) && input.startDate<=dateUpper(c.ended_on)))
        return back(req,org,userId,"overlap");
      const {data:attendance}=await admin.from("tt_employees").select("id")
        .eq("organization_id",org).eq("user_id",userId).maybeSingle();
      const {data:created,error}=await admin.from("hr_employee_contracts")
        .insert({organization_id:org,user_id:userId,tt_employee_id:attendance?.id??null,
          started_on:input.startDate,ended_on:input.endDate,contract_type:input.contractType,
          country_code:input.countryCode,contract_status:"ACTIVE",created_by:session.user.id})
        .select("id").single();
      if(error||!created)throw Error("CONTRACT_CREATE_FAILED");
      const {error:versionError}=await admin.from("hr_employee_contract_versions")
        .insert(termsRow(created.id,org,1,session.user.id,input));
      if(versionError){
        await admin.from("hr_employee_contracts").delete().eq("organization_id",org).eq("id",created.id);
        throw Error("VERSION_CREATE_FAILED");
      }
      const {error:auditError}=await admin.from("hr_employee_contract_activity")
        .insert({organization_id:org,contract_id:created.id,actor_id:session.user.id,action:"CREATED",
          detail:{started_on:input.startDate,ended_on:input.endDate,job_title:input.jobTitle}});
      if(auditError){
        await admin.from("hr_employee_contracts").delete().eq("organization_id",org).eq("id",created.id);
        throw Error("AUDIT_FAILED");
      }
      return back(req,org,userId,"created");
    }

    const contractId=String(data.get("contract_id")||"");
    if(!isUuid(contractId))return back(req,org,userId,"invalid");
    const {data:contract,error:contractError}=await admin.from("hr_employee_contracts")
      .select("id,started_on,ended_on,contract_type,country_code").eq("organization_id",org)
      .eq("user_id",userId).eq("id",contractId).maybeSingle();
    if(contractError||!contract)return back(req,org,userId,"missing");

    if(action==="post_attendance_compensation"){
      if(session.membership.role!=="owner")return back(req,org,userId,"auth_owner_required");
      const proposalId=String(data.get("proposal_id")??"");
      const caseId=String(data.get("case_id")??"");
      const targetPeriodId=String(data.get("target_period_id")??"");
      const bucket=String(data.get("pay_bucket")??"");
      const explicit=String(data.get("confirm_apply_attendance")??"");
      const buckets=["REGULAR","OVERTIME_150","OVERTIME_200","OVERTIME_300",
        "NIGHT_DIFFERENTIAL","SUNDAY_PREMIUM","HOLIDAY_WORKED","PAID_BREAK",
        "UNPAID_MEAL_DEDUCTION","TARDINESS_DEDUCTION","COMP_TIME_ACCRUED"];
      if(!isUuid(proposalId)||!isUuid(caseId)||!isUuid(targetPeriodId)||
         !buckets.includes(bucket)||explicit!=="on")
        return back(req,org,userId,"invalid");
      const {data:scopedCase,error:caseError}=await admin.from("hr_contract_reconciliation_cases")
        .select("id").eq("organization_id",org).eq("contract_id",contractId)
        .eq("employee_user_id",userId).eq("id",caseId).eq("status","OPEN").maybeSingle();
      if(caseError||!scopedCase)return back(req,org,userId,"missing");
      const {data:proposal,error:proposalError}=await admin.from("hr_contract_compensation_proposals")
        .select("id").eq("organization_id",org).eq("case_id",caseId)
        .eq("kind","ATTENDANCE_MINUTES").eq("id",proposalId).maybeSingle();
      if(proposalError||!proposal)return back(req,org,userId,"missing");
      const {data:result,error:postError}=await admin.rpc("hr_apply_contract_attendance_compensation",{
        p_org:org,p_proposal:proposalId,p_actor:session.user.id,
        p_target_period:targetPeriodId,p_bucket:bucket
      });
      if(postError||!result)throw Error("HR_ATTENDANCE_RETROACTIVE_POST_FAILED");
      const status=(result as {status?:string}).status;
      if(status==="POSTED")return back(req,org,userId,"attendance_posted");
      if(status==="ALREADY_APPLIED")return back(req,org,userId,"attendance_already_applied");
      if(status==="ALREADY_APPLIED_WITH_OTHER_PARAMETERS")return back(req,org,userId,"attendance_applied_conflict");
      if(status==="INDEPENDENT_APPROVAL_REQUIRED")return back(req,org,userId,"leave_post_needs_approval");
      if(status==="ORIGINAL_PERIOD_NOT_LOCKED")return back(req,org,userId,"attendance_orig_not_locked");
      if(status==="TARGET_PERIOD_NOT_ELIGIBLE")return back(req,org,userId,"attendance_target_invalid");
      if(status==="CATEGORY_NOT_IN_ORIGINAL_CARD")return back(req,org,userId,"attendance_category_invalid");
      if(status==="INSUFFICIENT_CATEGORY_MINUTES")return back(req,org,userId,"attendance_insufficient_minutes");
      if(status==="DAY_CATEGORY_ALREADY_RECONCILED")return back(req,org,userId,"attendance_day_reconciled");
      if(status==="TIMECARD_WITH_ORIGINAL_PERIOD_REQUIRED")return back(req,org,userId,"attendance_source_missing");
      if(status==="EMPLOYEE_INACTIVE")return back(req,org,userId,"leave_post_employee_inactive");
      if(status==="REVIEW_STALE"||status==="EVIDENCE_STALE"||
        status==="CONTRACT_DATE_STALE")return back(req,org,userId,"evidence_stale");
      if(status==="CASE_CLOSED")return back(req,org,userId,"reconciliation_closed");
      return back(req,org,userId,"error");
    }

    if(action==="post_leave_compensation"){
      if(session.membership.role!=="owner")return back(req,org,userId,"auth_owner_required");
      const proposalId=String(data.get("proposal_id")??"");
      const caseId=String(data.get("case_id")??"");
      const confirmed=String(data.get("confirm_apply_ledger")??"");
      if(!isUuid(proposalId)||!isUuid(caseId)||confirmed!=="on")
        return back(req,org,userId,"invalid");
      const {data:scopedCase,error:caseError}=await admin.from("hr_contract_reconciliation_cases")
        .select("id").eq("organization_id",org).eq("contract_id",contractId)
        .eq("employee_user_id",userId).eq("id",caseId).eq("status","OPEN").maybeSingle();
      if(caseError||!scopedCase)return back(req,org,userId,"missing");
      const {data:proposal,error:proposalError}=await admin.from("hr_contract_compensation_proposals")
        .select("id").eq("organization_id",org).eq("case_id",caseId)
        .eq("kind","LEAVE_BALANCE").eq("id",proposalId).maybeSingle();
      if(proposalError||!proposal)return back(req,org,userId,"missing");

      const {data:result,error:postError}=await admin.rpc("hr_apply_contract_leave_compensation",{
        p_org:org,p_proposal:proposalId,p_actor:session.user.id
      });
      if(postError){
        const msg=postError.message??"";
        if(msg.includes("INSUFFICIENT_LEAVE_BALANCE"))
          return back(req,org,userId,"leave_post_insufficient");
        throw Error("HR_LEAVE_POST_FAILED");
      }
      const state=(result as {status?:string}|null)?.status;
      if(state==="POSTED")return back(req,org,userId,"leave_posted");
      if(state==="ALREADY_POSTED")return back(req,org,userId,"leave_already_posted");
      if(state==="BUCKET_NOT_ELIGIBLE")return back(req,org,userId,"leave_post_bucket_ineligible");
      if(state==="BUCKET_ALREADY_RECONCILED")return back(req,org,userId,"leave_already_reconciled");
      if(state==="INDEPENDENT_APPROVAL_REQUIRED")return back(req,org,userId,"leave_post_needs_approval");
      if(state==="EMPLOYEE_INACTIVE")return back(req,org,userId,"leave_post_employee_inactive");
      if(state==="EVIDENCE_STALE"||state==="REVIEW_STALE"||
        state==="CONTRACT_DATE_STALE")return back(req,org,userId,"evidence_stale");
      if(state==="CASE_CLOSED")return back(req,org,userId,"reconciliation_closed");
      return back(req,org,userId,"error");
    }

    if(action==="authorize_compensation"){
      if(session.membership.role!=="owner")return back(req,org,userId,"auth_owner_required");
      const proposalId=String(data.get("proposal_id")??"");
      const caseId=String(data.get("case_id")??"");
      const decision=String(data.get("auth_decision")??"");
      const reason=String(data.get("auth_reason")??"").trim();
      const explicit=String(data.get("confirm_no_posting")??"");
      if(!isUuid(proposalId)||!isUuid(caseId)||
        !["APPROVE","REJECT"].includes(decision)||
        reason.length<10||reason.length>500||explicit!=="on")
        return back(req,org,userId,"invalid");

      const {data:scopedCase,error:caseError}=await admin.from("hr_contract_reconciliation_cases")
        .select("id").eq("organization_id",org).eq("contract_id",contractId)
        .eq("employee_user_id",userId).eq("id",caseId)
        .eq("status","OPEN").maybeSingle();
      if(caseError||!scopedCase)return back(req,org,userId,"missing");
      const {data:scopedProposal,error:proposalError}=await admin.from("hr_contract_compensation_proposals")
        .select("id").eq("organization_id",org).eq("case_id",caseId)
        .eq("id",proposalId).maybeSingle();
      if(proposalError||!scopedProposal)return back(req,org,userId,"missing");

      const {data:outcome,error:authorizationError}=await admin.rpc(
        "hr_authorize_contract_compensation",{
          p_org:org,p_proposal:proposalId,p_actor:session.user.id,
          p_decision:decision,p_reason:reason
        });
      if(authorizationError||!outcome)throw Error("HR_COMPENSATION_AUTH_FAILED");
      const status=(outcome as {status?:string}).status;
      if(status==="AUTHORIZED_FOR_SEPARATE_POSTING")return back(req,org,userId,"comp_auth_approved");
      if(status==="REJECTED")return back(req,org,userId,"comp_auth_rejected");
      if(status==="EXISTING")return back(req,org,userId,"comp_auth_existing");
      if(status==="ALREADY_DECIDED")return back(req,org,userId,"comp_auth_decided");
      if(status==="CASE_CLOSED")return back(req,org,userId,"reconciliation_closed");
      return back(req,org,userId,"error");
    }

    if(action==="propose_adjustment"){
      const caseId=String(data.get("case_id")??"");
      const evidenceId=String(data.get("evidence_id")??"");
      const kind=String(data.get("compensation_kind")??"");
      const rationale=String(data.get("compensation_reason")??"").trim();
      const bucketId=String(data.get("leave_bucket_id")??"");
      const day=String(data.get("attendance_date")??"");
      const amount=String(data.get("delta_units")??"");
      const minutes=String(data.get("delta_minutes")??"");
      if(!isUuid(caseId)||!isUuid(evidenceId)||rationale.length<10||rationale.length>500||
        !["LEAVE_BALANCE","ATTENDANCE_MINUTES"].includes(kind))return back(req,org,userId,"invalid");
      let units:number|null=null,deltaMinutes:number|null=null;
      if(kind==="LEAVE_BALANCE"){
        if(!isUuid(bucketId)||day||minutes||!/^-?\d{1,3}(?:\.\d{1,4})?$/.test(amount))
          return back(req,org,userId,"invalid");
        units=Number(amount);
        if(!Number.isFinite(units)||units===0||Math.abs(units)>366)
          return back(req,org,userId,"invalid");
      }else{
        if(bucketId||amount||!isoDate(day)||!/^-?\d{1,4}$/.test(minutes))
          return back(req,org,userId,"invalid");
        deltaMinutes=Number(minutes);
        if(!Number.isSafeInteger(deltaMinutes)||deltaMinutes===0||Math.abs(deltaMinutes)>1440)
          return back(req,org,userId,"invalid");
      }
      const {data:scopedCase,error:scopeError}=await admin.from("hr_contract_reconciliation_cases")
        .select("id").eq("organization_id",org).eq("contract_id",contractId)
        .eq("employee_user_id",userId).eq("id",caseId).eq("status","OPEN").maybeSingle();
      if(scopeError||!scopedCase)return back(req,org,userId,"missing");
      const {data:outcome,error:proposalError}=await admin.rpc("hr_propose_contract_compensation",{
        p_org:org,p_case:caseId,p_evidence:evidenceId,p_actor:session.user.id,
        p_kind:kind,p_leave_bucket:kind==="LEAVE_BALANCE"?bucketId:null,
        p_attendance_date:kind==="ATTENDANCE_MINUTES"?day:null,
        p_delta_units:units,p_delta_minutes:deltaMinutes,p_reason:rationale
      });
      if(proposalError||!outcome)throw Error("HR_COMPENSATION_PROPOSAL_FAILED");
      const state=(outcome as {status?:string}).status;
      if(state==="PROPOSED")return back(req,org,userId,"proposal_created");
      if(state==="EXISTING")return back(req,org,userId,"proposal_existing");
      if(state==="REVIEW_REQUIRED")return back(req,org,userId,"proposal_review_required");
      if(state==="EVIDENCE_STALE")return back(req,org,userId,"evidence_stale");
      if(state==="CASE_CLOSED")return back(req,org,userId,"reconciliation_closed");
      if(state==="CONTRACT_DATE_CHANGED")return back(req,org,userId,"reconciliation_stale");
      return back(req,org,userId,"error");
    }

    if(action==="review_action"){
      const caseId=String(data.get("case_id")??"");
      const evidenceId=String(data.get("evidence_id")??"");
      const code=String(data.get("action_code")??"");
      const decision=String(data.get("decision")??"");
      const note=String(data.get("review_note")??"").trim();
      if(!isUuid(caseId)||!isUuid(evidenceId)||!/^[A-Z_]{5,80}$/.test(code)||
        !["VERIFIED","ADJUSTMENT_REQUIRED","NOT_APPLICABLE"].includes(decision)||
        note.length<10||note.length>500)return back(req,org,userId,"invalid");
      const {data:scopedCase,error:caseScopeError}=await admin.from("hr_contract_reconciliation_cases")
        .select("id").eq("organization_id",org).eq("contract_id",contractId)
        .eq("id",caseId).maybeSingle();
      if(caseScopeError||!scopedCase)return back(req,org,userId,"missing");
      const {data:outcome,error:reviewError}=await admin.rpc("hr_review_contract_reconciliation_action",{
        p_org:org,p_case:caseId,p_evidence:evidenceId,p_actor:session.user.id,
        p_action_code:code,p_decision:decision,p_note:note
      });
      if(reviewError||!outcome)throw Error("HR_RECON_REVIEW_FAILED");
      const state=(outcome as {status?:string}).status;
      if(state==="RECORDED")return back(req,org,userId,"review_recorded");
      if(state==="EXISTING")return back(req,org,userId,"review_existing");
      if(state==="ALREADY_CLOSED")return back(req,org,userId,"reconciliation_closed");
      if(state==="EVIDENCE_REQUIRED")return back(req,org,userId,"evidence_required");
      if(state==="STALE_EVIDENCE")return back(req,org,userId,"evidence_stale");
      return back(req,org,userId,"error");
    }

    if(action==="capture_case"){
      const caseId=String(data.get("case_id")??"");
      const note=String(data.get("review_note")??"").trim();
      if(!isUuid(caseId)||note.length<10||note.length>500)
        return back(req,org,userId,"invalid");
      const {data:scopedCase,error:lookupError}=await admin.from("hr_contract_reconciliation_cases")
        .select("id").eq("organization_id",org).eq("contract_id",contractId)
        .eq("id",caseId).maybeSingle();
      if(lookupError||!scopedCase)return back(req,org,userId,"missing");
      const {data:outcome,error:caseError}=await admin.rpc("hr_capture_contract_reconciliation_evidence",{
        p_org:org,p_case:caseId,p_actor:session.user.id,p_note:note
      });
      if(caseError||!outcome)throw Error("HR_RECON_EVIDENCE_CAPTURE_FAILED");
      const state=(outcome as {status?:string}).status;
      if(state==="CAPTURED")return back(req,org,userId,"evidence_captured");
      if(state==="EXISTING")return back(req,org,userId,"evidence_existing");
      if(state==="ALREADY_CLOSED")return back(req,org,userId,"reconciliation_closed");
      if(state==="START_DATE_CHANGED")return back(req,org,userId,"reconciliation_stale");
      return back(req,org,userId,"error");
    }

    if(action==="document_exception"){
      if(session.membership.role!=="owner")
        return back(req,org,userId,"auth_owner_required");
      const caseId=String(data.get("case_id")??"");
      const evidenceId=String(data.get("evidence_id")??"");
      const note=String(data.get("exception_note")??"").trim();
      const confirmed=String(data.get("confirm_preserve_original")??"");
      if(!isUuid(caseId)||!isUuid(evidenceId)||
        note.length<30||note.length>1000||confirmed!=="on")
        return back(req,org,userId,"invalid");
      const {data:scopedCase,error:caseError}=await admin.from("hr_contract_reconciliation_cases")
        .select("id,requested_by").eq("organization_id",org)
        .eq("contract_id",contractId).eq("employee_user_id",userId)
        .eq("id",caseId).eq("status","OPEN").maybeSingle();
      if(caseError||!scopedCase)return back(req,org,userId,"missing");
      if(scopedCase.requested_by===session.user.id)
        return back(req,org,userId,"exception_independence_required");
      const {data:result,error:decisionError}=await admin.rpc(
        "hr_document_contract_reconciliation_exception",{
          p_org:org,p_case:caseId,p_evidence:evidenceId,
          p_actor:session.user.id,p_note:note
        });
      if(decisionError||!result)throw Error("HR_EXCEPTION_DISPOSITION_FAILED");
      const state=(result as {status?:string}).status;
      if(state==="DOCUMENTED_EXCEPTION")
        return back(req,org,userId,"exception_documented");
      if(state==="EXISTING")return back(req,org,userId,"exception_existing");
      if(state==="PENDING_ACTIONS"||state==="UNAPPLIED_PROPOSALS")
        return back(req,org,userId,"exception_pending");
      if(state==="EVIDENCE_STALE"||state==="STALE_OR_SELF_PROPOSAL")
        return back(req,org,userId,"evidence_stale");
      if(state==="SAFE_RETRY_OR_REVIEW_REQUIRED"||state==="NO_DOCUMENTED_CONFLICT")
        return back(req,org,userId,"exception_not_eligible");
      if(state==="ALREADY_CLOSED")return back(req,org,userId,"reconciliation_closed");
      return back(req,org,userId,"error");
    }

    if(action==="resolve_case"){
      const caseId=String(data.get("case_id")??"");
      const resolution=String(data.get("resolution")??"");
      const note=String(data.get("resolution_note")??"").trim();
      if(!isUuid(caseId)||!["RETRY_SAFE","REJECT"].includes(resolution)||
         note.length<10||note.length>500)return back(req,org,userId,"invalid");
      const {data:scopedCase,error:scopeError}=await admin.from("hr_contract_reconciliation_cases")
        .select("id").eq("organization_id",org).eq("contract_id",contractId)
        .eq("employee_user_id",userId).eq("id",caseId).eq("status","OPEN").maybeSingle();
      if(scopeError||!scopedCase)return back(req,org,userId,"missing");
      const {data:outcome,error:caseError}=await admin.rpc("hr_process_contract_reconciliation_case",{
        p_org:org,p_case:caseId,p_actor:session.user.id,
        p_resolution:resolution,p_note:note
      });
      if(caseError||!outcome)throw Error("RECONCILIATION_RESOLUTION_FAILED");
      const state=(outcome as {status?:string}).status;
      if(state==="RESOLVED")return back(req,org,userId,"reconciliation_resolved");
      if(state==="REJECTED")return back(req,org,userId,"reconciliation_rejected");
      if(state==="COMPENSATION_DISPOSITION_REQUIRED")
        return back(req,org,userId,"compensation_disposition_required");
      if(state==="REVIEW_REQUIRED")return back(req,org,userId,"review_required");
      if(state==="ALREADY_CLOSED")return back(req,org,userId,"reconciliation_closed");
      if(state==="START_DATE_CHANGED")return back(req,org,userId,"reconciliation_stale");
      return back(req,org,userId,"error");
    }

    if(action==="correct_start"||action==="preview_start"){
      const date=String(data.get("new_start_date")??"");
      const reason=String(data.get("correction_reason")??"").trim();
      if(!isoDate(date)||reason.length<10||reason.length>500)
        return back(req,org,userId,"invalid");
      const {data:result,error:correctionError}=await admin.rpc("hr_correct_first_contract_start",{
        p_org:org,p_contract:contractId,p_actor:session.user.id,
        p_new_start:date,p_reason:reason,p_dry_run:action==="preview_start"
      });
      if(correctionError||!result)throw Error("CONTRACT_CORRECTION_FAILED");
      const status=(result as {status?:string}).status;
      if(status==="REVIEW_REQUIRED")return back(req,org,userId,"review_required");
      if(status==="APPLIED")return back(req,org,userId,"corrected");
      if(status==="SAFE")return back(req,org,userId,"correction_safe");
      return back(req,org,userId,"unchanged");
    }

    if(action==="conditions"){
      // Se preservan todas las versiones previas; no se reescriben periodos efectivos.
      const input=parseContractInput(data,"conditions");
      if(input.startDate!==contract.started_on||input.endDate!==contract.ended_on ||
         input.contractType!==contract.contract_type||input.countryCode!==contract.country_code)
        return back(req,org,userId,"invalid");
      const {data:previous,error:prevError}=await admin.from("hr_employee_contract_versions")
        .select("version_no,effective_date").eq("organization_id",org).eq("contract_id",contractId)
        .order("version_no",{ascending:false}).limit(1).maybeSingle();
      if(prevError||!previous||input.effectiveDate<=previous.effective_date)
        return back(req,org,userId,"chronology");
      const {data:newVersion,error:versionError}=await admin.from("hr_employee_contract_versions")
        .insert(termsRow(contractId,org,previous.version_no+1,session.user.id,input)).select("id").single();
      if(versionError||!newVersion)throw Error("VERSION_CREATE_FAILED");
      const {error:auditError}=await admin.from("hr_employee_contract_activity")
        .insert({organization_id:org,contract_id:contractId,actor_id:session.user.id,
          action:input.changeType==="PROMOTION"?"PROMOTED":"CONDITIONS_UPDATED",
          detail:{effective_date:input.effectiveDate,job_title:input.jobTitle,version_no:previous.version_no+1}});
      if(auditError){
        await admin.from("hr_employee_contract_versions").delete()
          .eq("organization_id",org).eq("id",newVersion.id);
        throw Error("AUDIT_FAILED");
      }
      return back(req,org,userId,"updated");
    }

    const file=data.get("contract_file");
    if(!(file instanceof File)||file.size===0||file.size>LIMIT)return back(req,org,userId,"file");
    if(![PDF,DOCX].includes(file.type))return back(req,org,userId,"file");
    const bytes=Buffer.from(await file.arrayBuffer());
    if(bytes.length!==file.size||bytes.length>LIMIT)return back(req,org,userId,"file");
    const isPdf=bytes.subarray(0,5).toString("ascii")==="%PDF-";
    const isDocx=bytes.subarray(0,4).toString("hex")==="504b0304" && bytes.includes(Buffer.from("word/document.xml"));
    if(!(file.type===PDF&&isPdf||file.type===DOCX&&isDocx))return back(req,org,userId,"file");
    const versionId=String(data.get("version_id")||"");
    if(versionId){
      if(!isUuid(versionId))return back(req,org,userId,"invalid");
      const {data:version}=await admin.from("hr_employee_contract_versions").select("id")
        .eq("organization_id",org).eq("contract_id",contractId).eq("id",versionId).maybeSingle();
      if(!version)return back(req,org,userId,"invalid");
    }
    const filename=file.name.replace(/[^a-z0-9._ -]/gi,"_").slice(0,240)||"contrato.pdf";
    const objectPath=org+"/"+userId+"/"+contractId+"/"+randomUUID()+(file.type===PDF?".pdf":".docx");
    const {error:uploadError}=await admin.storage.from(BUCKET).upload(objectPath,bytes,
      {contentType:file.type,upsert:false,cacheControl:"0"});
    if(uploadError)throw Error("UPLOAD_FAILED");
    const {data:record,error:recordError}=await admin.from("hr_employee_contract_documents")
      .insert({organization_id:org,contract_id:contractId,version_id:versionId||null,
        object_path:objectPath,filename,mime_type:file.type,byte_size:file.size,
        sha256:createHash("sha256").update(bytes).digest("hex"),uploaded_by:session.user.id}).select("id").single();
    if(recordError||!record){
      await admin.storage.from(BUCKET).remove([objectPath]);
      throw Error("DOCUMENT_INDEX_FAILED");
    }
    const {error:auditError}=await admin.from("hr_employee_contract_activity")
      .insert({organization_id:org,contract_id:contractId,actor_id:session.user.id,
        action:"DOCUMENT_UPLOADED",detail:{filename,byte_size:file.size}});
    if(auditError){
      await admin.from("hr_employee_contract_documents").delete()
        .eq("organization_id",org).eq("id",record.id);
      await admin.storage.from(BUCKET).remove([objectPath]);
      throw Error("AUDIT_FAILED");
    }
    return back(req,org,userId,"uploaded");
  }catch{
    return back(req,org,userId,"error");
  }
}

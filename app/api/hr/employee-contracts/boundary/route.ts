import {companyContext} from "../../../../../lib/company-server";
import {createAdminSupabase} from "../../../../../lib/admin";
import {isUuid} from "../../../../../lib/workspace-sandbox";
import {consumeRateLimit} from "../../../../../lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";

function response(body:unknown,status=200){
  return Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
}

/** Lectura privada por solicitud explícita: nunca genera asientos contables. */
export async function GET(req:Request){
  const q=new URL(req.url).searchParams;
  const org=q.get("organizationId")??"";
  const employeeUserId=q.get("employeeUserId")??"";
  const contractId=q.get("contractId")??"";
  const caseId=q.get("caseId")??"";
  if(![org,employeeUserId,contractId,caseId].every(isUuid))
    return response({error:"INVALID_REQUEST"},400);
  const session=await companyContext(org);
  if(!session?.manager)return response({error:"FORBIDDEN"},403);

  try{
    const rate=await consumeRateLimit("hr-boundary-preview:"+org+":"+session.user.id,20,60);
    if(!rate.allowed)return response({error:"RATE_LIMITED"},429);
  }catch{return response({error:"RATE_LIMIT_UNAVAILABLE"},503);}

  const admin=createAdminSupabase();
  const {data:record,error:lookupError}=await admin.from("hr_contract_reconciliation_cases")
    .select("id").eq("organization_id",org)
    .eq("contract_id",contractId).eq("employee_user_id",employeeUserId)
    .eq("id",caseId).eq("status","OPEN").maybeSingle();
  if(lookupError)return response({error:"LOOKUP_UNAVAILABLE"},503);
  if(!record)return response({error:"NOT_FOUND"},404);

  const {data,error}=await admin.rpc("hr_preview_contract_boundary_impact",{
    p_org:org,p_case:caseId,p_actor:session.user.id
  });
  if(error||!data)return response({error:"BOUNDARY_PREVIEW_UNAVAILABLE"},503);
  const {data:readiness,error:readyError}=await admin.rpc(
    "hr_preview_contract_reconciliation_readiness",{
      p_org:org,p_case:caseId,p_actor:session.user.id
    });
  if(readyError||!readiness)return response({error:"CLOSURE_READINESS_UNAVAILABLE"},503);
  return response({...data,closure:readiness});
}

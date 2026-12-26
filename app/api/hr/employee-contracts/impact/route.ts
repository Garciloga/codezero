import {companyContext} from "../../../../../lib/company-server";
import {createAdminSupabase} from "../../../../../lib/admin";
import {isUuid} from "../../../../../lib/workspace-sandbox";
import {isoDate} from "../../../../../lib/hr/employee-contracts";
import {consumeRateLimit} from "../../../../../lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";

function noStore(payload:unknown,status=200){
  return Response.json(payload,{status,headers:{"Cache-Control":"private, no-store"}});
}

/** Vista previa de solo lectura: requiere administración activa y pertenencia al tenant.
 * Los contadores son diagnósticos; la modificación real vuelve a validar en SQL. */
export async function GET(req:Request){
  const q=new URL(req.url).searchParams;
  const org=q.get("organizationId")??"";
  const userId=q.get("employeeUserId")??"";
  const contractId=q.get("contractId")??"";
  const newStart=q.get("newStart")??"";
  if(!isUuid(org)||!isUuid(userId)||!isUuid(contractId)||!isoDate(newStart))
    return noStore({error:"INVALID_REQUEST"},400);

  const session=await companyContext(org);
  if(!session?.manager)return noStore({error:"FORBIDDEN"},403);

  try {
    const rate=await consumeRateLimit("hr-contract-impact:"+org+":"+session.user.id,30,60);
    if(!rate.allowed)return noStore({error:"RATE_LIMITED"},429);
  }catch{return noStore({error:"RATE_LIMIT_UNAVAILABLE"},503);}

  const admin=createAdminSupabase();
  const {data:contract,error:contractError}=await admin.from("hr_employee_contracts")
    .select("id").eq("organization_id",org).eq("id",contractId)
    .eq("user_id",userId).maybeSingle();
  if(contractError)return noStore({error:"CONTRACT_LOOKUP_UNAVAILABLE"},503);
  if(!contract)return noStore({error:"NOT_FOUND"},404);

  const {data,error}=await admin.rpc("hr_preview_contract_correction_impact",{
    p_org:org,p_contract:contractId,p_actor:session.user.id,p_new_start:newStart
  });
  if(error||!data)return noStore({error:"IMPACT_PREVIEW_UNAVAILABLE"},503);
  return noStore(data);
}

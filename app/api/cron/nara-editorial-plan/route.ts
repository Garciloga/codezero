import {createHmac,timingSafeEqual} from "node:crypto";
import {NextResponse} from "next/server";
import {createAdminSupabase} from "../../../../lib/admin";
import {configuredTargets} from "../../../../lib/nara/publication-authoring";
import {planOrganicEditorial} from "../../../../lib/nara/editorial-intelligence";
import {extractEditorialEvidence} from "../../../../lib/nara/editorial-evidence";
import {mexicoWeekStart} from "../../../../lib/nara/weekly-calendar";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const respond=(body:unknown,status=200)=>NextResponse.json(body,{
  status,headers:{"Cache-Control":"private, no-store"}
});
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
function cronAuthorized(request:Request):boolean{
  const secret=process.env.CRON_SECRET;
  if(!secret||secret.length<32)return false;
  const value=request.headers.get("authorization")||"";
  if(!value.startsWith("Bearer "))return false;
  const token=value.slice(7);
  if(token.length!==secret.length)return false;
  return timingSafeEqual(
    createHmac("sha256",secret).update("nara-editorial-plan").digest(),
    createHmac("sha256",token).update("nara-editorial-plan").digest()
  );
}
/**
 * Unattended weekly idea generation. Deliberately NOT a posting worker:
 * it stores up to three ideas, without scheduling or touching providers.
 */
export async function GET(request:Request){
  if(process.env.GARCILOGA_NARA_QUEUE_ENABLED!=="1"||
     process.env.GARCILOGA_NARA_EDITORIAL_PLAN_ENABLED!=="1")
    return respond({error:"NOT_FOUND"},404);
  if(!cronAuthorized(request))return respond({error:"FORBIDDEN"},403);
  const actor=process.env.GARCILOGA_NARA_OWNER_ID||"";
  if(!uuid.test(actor))return respond({error:"OWNER_NOT_CONFIGURED"},503);
  const targets=configuredTargets(process.env.GARCILOGA_NARA_ALLOWED_TARGETS);
  if(!targets.length)return respond({error:"TARGETS_NOT_CONFIGURED"},503);

  const db=createAdminSupabase();
  const [policyResult,jobsResult,metricsResult]=await Promise.all([
    db.rpc("nara_queue_owner_get_autonomy",{p_actor:actor}),
    db.rpc("nara_queue_owner_list",{p_actor:actor,p_limit:50}),
    db.rpc("nara_queue_owner_metric_samples",{p_actor:actor,p_limit:100})
  ]);
  if(policyResult.error||jobsResult.error||metricsResult.error)
    return respond({error:"EDITORIAL_SOURCES_UNAVAILABLE"},503);
  const policy=Array.isArray(policyResult.data)?policyResult.data[0]:null;
  if(!policy?.enabled)return respond({
    created:0,reason:"EDITORIAL_DELEGATION_PAUSED",published:false
  });
  if(policy.paid_spend_allowed!==false)return respond({error:"SPEND_POLICY_UNSAFE"},409);
  const allowed=new Set<string>(Array.isArray(policy.allowed_channels)?policy.allowed_channels:[]);
  const eligible=targets.filter(t=>allowed.has(t.channel));
  if(!eligible.length)return respond({error:"NO_ELIGIBLE_SOCIAL_TARGETS"},409);

  const now=new Date();
  const {history,signals}=extractEditorialEvidence(jobsResult.data,metricsResult.data);
  const plan=planOrganicEditorial({
    at:now.toISOString(),history,signals,targets:eligible,maxIdeas:3
  });
  if(!plan.ideas.length)return respond({error:"NO_EDITORIAL_IDEAS"},409);
  const week=mexicoWeekStart(now);
  const records=plan.ideas.map(idea=>({
    topic:idea.topic,provider:idea.provider,channel:idea.channel,
    accountId:idea.accountId,accountIdentity:idea.accountIdentity,
    locale:idea.locale,text:idea.text,format:idea.format
  }));
  const {data,error}=await db.rpc("nara_editorial_prepare_week",{
    p_actor:actor,p_week_start:week,p_ideas:records
  });
  if(error)return respond({error:"WEEKLY_PLAN_NOT_SAVED"},503);
  return respond({
    weekStart:week,ideasConsidered:records.length,
    created:Number(data)||0,idempotent:true,
    source:"nara_editorial_v1",published:false,scheduled:false,
    requiresExternalReconciliation:true,spendAllowed:false
  });
}

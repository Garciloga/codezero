import {createHmac,timingSafeEqual} from "node:crypto";
import {NextResponse} from "next/server";
import {createAdminSupabase} from "../../../../lib/admin";
import {buildDraft,configuredTargets} from "../../../../lib/nara/publication-authoring";
import {planOrganicEditorial} from "../../../../lib/nara/editorial-intelligence";
import {extractEditorialEvidence} from "../../../../lib/nara/editorial-evidence";
import {mexicoWeekStart} from "../../../../lib/nara/weekly-calendar";
import {classifyNaraCronOrigin} from "../../../../lib/nara/cron-origin-hint";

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

  // Headers are untrusted hints only; never authenticate or certify origin
  // from them. Preserve CRON_SECRET and all existing fail-closed guards.
  const originHint=classifyNaraCronOrigin(request.headers);
  console.info("nara_editorial_cron_authenticated",JSON.stringify({
    at:new Date().toISOString(),originHint,
    schedulerOriginVerified:false,providerContacted:false
  }));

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
  // Prepare the following week, leaving the existing week's social queue intact.
  const week=mexicoWeekStart(new Date(now.getTime()+7*86400_000));
  const records=plan.ideas.map(idea=>({
    topic:idea.topic,provider:idea.provider,channel:idea.channel,
    accountId:idea.accountId,accountIdentity:idea.accountIdentity,
    locale:idea.locale,text:idea.text,format:idea.format
  }));
  const {data,error}=await db.rpc("nara_editorial_prepare_week",{
    p_actor:actor,p_week_start:week,p_ideas:records
  });
  if(error)return respond({error:"WEEKLY_PLAN_NOT_SAVED"},503);

  // The second capability is opt-in and creates DRAFTS ONLY.
  // A weekly idea does not become a provider post, even after materialization.
  let draftsCreated=0;
  let draftsMode:"disabled"|"materialized"="disabled";
  if(process.env.GARCILOGA_NARA_EDITORIAL_DRAFTS_ENABLED==="1"){
    const stored=await db.rpc("nara_editorial_service_week",{
      p_actor:actor,p_week_start:week
    });
    if(stored.error||!Array.isArray(stored.data)||stored.data.length<1||
       stored.data.length>3)return respond({error:"WEEKLY_IDEAS_UNAVAILABLE"},503);
    const drafts=[];
    for(const item of stored.data){
      const slot=Number(item.slot);
      if(!Number.isInteger(slot)||slot<1||slot>3 ||
         typeof item.content_text!=="string")
        return respond({error:"INVALID_SAVED_EDITORIAL_IDEA"},409);
      const target=eligible.find(t=>t.provider===item.provider &&
        t.channel===item.channel&&t.accountId===item.account_id &&
        t.accountIdentity===item.account_identity);
      if(!target)return respond({error:"SAVED_TARGET_DISCONNECTED"},409);
      // Monday / Wednesday / Friday at 12:00 CDMX in the 2026 timezone.
      // The DB verifies each due date belongs to the stored local week.
      const dueAt=new Date(Date.parse(week+"T18:00:00.000Z")+
        (slot-1)*2*86400_000).toISOString();
      try{
        const draft=buildDraft({
          provider:target.provider,channel:target.channel,
          accountId:target.accountId,locale:item.locale,
          text:item.content_text,dueAt,media:[]
        },[target],now.getTime());
        drafts.push({slot,dueAt:draft.dueAt,contentHash:draft.contentHash});
      }catch{return respond({error:"INVALID_WEEKLY_DRAFT"},409);}
    }
    const materialized=await db.rpc("nara_editorial_materialize_drafts",{
      p_actor:actor,p_week_start:week,p_drafts:drafts
    });
    if(materialized.error)return respond({error:"DRAFT_MATERIALIZATION_FAILED"},503);
    draftsCreated=Number(materialized.data)||0;
    draftsMode="materialized";
  }
  // Optional, guarded INTERNAL scheduling. This does not contact providers.
  // SQL permits only LinkedIn / Buffer after a recent, verified handover,
  // without competing with the existing ChatGPT autopilot or exceeding quota.
  let scheduledCreated=0;
  let schedulingMode:"disabled"|"blocked"|"scheduled"="disabled";
  if(process.env.GARCILOGA_NARA_EDITORIAL_AUTOSCHEDULE_ENABLED==="1"){
    if(process.env.GARCILOGA_NARA_EDITORIAL_DRAFTS_ENABLED!=="1")
      return respond({error:"DRAFT_STAGE_REQUIRED"},409);
    const scheduled=await db.rpc("nara_editorial_schedule_safe_week",{
      p_actor:actor,p_week_start:week
    });
    if(scheduled.error)return respond({error:"WEEKLY_SCHEDULING_UNAVAILABLE"},503);
    const count=Number(scheduled.data);
    if(!Number.isSafeInteger(count)||count<0||count>3)
      return respond({error:"INVALID_SCHEDULING_RECEIPT"},503);
    scheduledCreated=count;
    schedulingMode=count>0?"scheduled":"blocked";
  }
  // Phase 4: durable proof that THIS AUTHENTICATED ROUTE completed
  // planning AND draft materialization. This does not establish whether
  // Vercel's scheduler or an authorized manual invocation called the route.
  // It never authorizes sending posts or transferring publisher ownership.
  let cronCompletionReceipt:"not_applicable"|"recorded"|"already_recorded"="not_applicable";
  if(draftsMode==="materialized"&&schedulingMode==="disabled"){
    const receipt=await db.rpc("nara_editorial_record_successful_cron",{
      p_actor:actor,p_week_start:week
    });
    if(receipt.error||typeof receipt.data!=="boolean")
      return respond({error:"EDITORIAL_COMPLETION_RECEIPT_UNAVAILABLE",
        published:false,providerContacted:false},503);
    cronCompletionReceipt=receipt.data?"recorded":"already_recorded";
  }
  console.info("nara_editorial_cron_completed",JSON.stringify({
    at:new Date().toISOString(),originHint,cronCompletionReceipt,
    draftsMode,draftsCreated,schedulingMode,scheduledCreated,
    schedulerOriginVerified:false,providerContacted:false,published:false
  }));
  return respond({
    cronCompletionReceipt,
    weekStart:week,ideasConsidered:records.length,
    created:Number(data)||0,idempotent:true,
    draftsMode,draftsCreated,schedulingMode,scheduledCreated,
    source:"nara_editorial_v1",
    published:false,scheduled:scheduledCreated>0,
    providerContacted:false,
    requiresExternalReconciliation:true,spendAllowed:false
  });
}

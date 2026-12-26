import {NextResponse} from "next/server";
import {createServerSupabase} from "../../../../lib/supabase-server";
import {createAdminSupabase,requireOwner} from "../../../../lib/admin";
import {consumeRateLimit} from "../../../../lib/rate-limit";
import {configuredTargets} from "../../../../lib/nara/publication-authoring";
import {readBufferFullInventory} from "../../../../lib/nara/buffer-full-inventory";
import {assessNaraPhase3} from "../../../../lib/nara/phase3-runtime-readiness";
import type {BufferReadState} from "../../../../lib/nara/phase3-runtime-readiness";
import {reconcileNaraDraftsWithExternal} from "../../../../lib/nara/phase2-draft-reconciliation";
import {assessNaraPhase5Shadow} from "../../../../lib/nara/phase5-shadow-readiness";
import {summarizeNaraConnectorEvidenceFreshness} from "../../../../lib/nara/connector-evidence-freshness";
import {nextNaraEditorialCronUtc} from "../../../../lib/nara/cron-next-run";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const hex=/^[a-f0-9]{24}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{
  status,headers:{"Cache-Control":"private, no-store"}
});

/**
 * Owner-only read-side preflight. Reads at most five pages from allowlisted
 * Buffer LinkedIn, never contacts Metricool, and never calls post mutation RPCs.
 * The ChatGPT Buffer connector is NOT a credential for the Next.js backend.
 */
export async function GET(){
  if(process.env.GARCILOGA_NARA_QUEUE_ENABLED!=="1")
    return reply({error:"NOT_FOUND"},404);
  const server=await createServerSupabase();
  const {data:{user},error}=await server.auth.getUser();
  if(error||!user)return reply({error:"FORBIDDEN"},403);
  try{await requireOwner(user.id);}catch{return reply({error:"FORBIDDEN"},403);}
  const limit=await consumeRateLimit("nara-phase3-readiness:"+user.id,4,300);
  if(!limit.allowed)return reply({error:"RATE_LIMITED"},429);

  const db=createAdminSupabase();
  const [executionResult,policyResult,jobsResult,cronReceiptResult,observationsResult]=await Promise.all([
    db.rpc("nara_queue_owner_execution_state",{p_actor:user.id}),
    db.rpc("nara_queue_owner_get_autonomy",{p_actor:user.id}),
    db.rpc("nara_queue_owner_list",{p_actor:user.id,p_limit:100}),
    db.rpc("nara_editorial_owner_latest_cron_success",{p_actor:user.id}),
    db.rpc("nara_connector_owner_latest",{p_actor:user.id,p_limit:100})
  ]);
  if(executionResult.error||policyResult.error||jobsResult.error||
     !Array.isArray(executionResult.data)||executionResult.data.length!==1||
     !Array.isArray(policyResult.data)||!Array.isArray(jobsResult.data)||
     cronReceiptResult.error||!Array.isArray(cronReceiptResult.data)||
     observationsResult.error||!Array.isArray(observationsResult.data))
    return reply({error:"NARA_PHASE3_DATA_UNAVAILABLE"},503);

  const execution=executionResult.data[0];
  if(execution.active_executor!=="chatgpt"&&execution.active_executor!=="backend")
    return reply({error:"NARA_PHASE3_EXECUTOR_UNKNOWN"},503);
  const policy=policyResult.data[0];
  const organizationId=process.env.GARCILOGA_NARA_BUFFER_ORGANIZATION_ID||"";
  const channelId=process.env.GARCILOGA_NARA_BUFFER_CHANNEL_ID||"";
  const apiKey=process.env.GARCILOGA_NARA_BUFFER_API_KEY||"";
  const configured=configuredTargets(process.env.GARCILOGA_NARA_ALLOWED_TARGETS);
  const linkedin=configured.find(t=>t.provider==="buffer"&&t.channel==="linkedin"&&
    t.accountId===channelId&&t.accountIdentity.startsWith("linkedin:"));
  let bufferReadState:BufferReadState="disabled";
  if(process.env.GARCILOGA_NARA_BUFFER_READ_ENABLED==="1"){
    if(!apiKey||!hex.test(organizationId)||!hex.test(channelId))
      bufferReadState="missing_credentials";
    else if(!linkedin) bufferReadState="not_allowlisted";
    else{
      try{
        const snapshot=await readBufferFullInventory({
          organizationId,channelId,apiKey
        });
        bufferReadState=snapshot.complete?"available":"partial";
      }catch{bufferReadState="unavailable";}
    }
  }
  const jobs=jobsResult.data;
  const report=assessNaraPhase3({
    queueEnabled:process.env.GARCILOGA_NARA_QUEUE_ENABLED==="1",
    planEnabled:process.env.GARCILOGA_NARA_EDITORIAL_PLAN_ENABLED==="1",
    draftsEnabled:process.env.GARCILOGA_NARA_EDITORIAL_DRAFTS_ENABLED==="1",
    cronSecretValid:typeof process.env.CRON_SECRET==="string"&&
      process.env.CRON_SECRET.length>=32,
    ownerConfigured:uuid.test(process.env.GARCILOGA_NARA_OWNER_ID||"")&&
      process.env.GARCILOGA_NARA_OWNER_ID===user.id,
    targetConfigured:configured.length>0,
    policyEnabled:policy?.enabled===true,
    paidSpendAllowed:policy?.paid_spend_allowed!==false,
    bufferReadState,
    activePublisher:execution.active_executor,
    backendReady:execution.backend_ready===true,
    backendPublishFlag:process.env.GARCILOGA_NARA_BUFFER_PUBLISH_ENABLED==="1",
    internalAutoscheduleFlag:process.env.GARCILOGA_NARA_EDITORIAL_AUTOSCHEDULE_ENABLED==="1",
    autonomousSchedulingFlag:process.env.GARCILOGA_NARA_AUTONOMOUS_SCHEDULING_ENABLED==="1",
    pendingInternalJobs:jobs.filter(j=>["scheduled","dispatching","external_scheduled"].includes(j.status)).length,
    recordedDrafts:jobs.filter(j=>j.status==="draft").length
  });
  const observedAt=new Date().toISOString();
  let phase5Shadow;
  let connectorEvidenceFreshness;
  try{
    connectorEvidenceFreshness=summarizeNaraConnectorEvidenceFreshness(
      observationsResult.data,observedAt
    );
    const reconciliation=reconcileNaraDraftsWithExternal(
      jobsResult.data,observationsResult.data,observedAt
    );
    phase5Shadow=assessNaraPhase5Shadow({
      phase3:report,reconciliation,
      latestAuthenticatedCronSuccess:cronReceiptResult.data[0]??null,
      observedAt
    });
  }catch{return reply({error:"NARA_PHASE5_SHADOW_UNAVAILABLE"},503);}
  return reply({...report,observedAt,phase5Shadow,connectorEvidenceFreshness,
    // Projection from committed schedule, not proof Vercel registered or ran it.
    cronNextExpectedAtUtc:nextNaraEditorialCronUtc(observedAt),
    cronRegisteredOnVercelVerified:false,
    // Source code/flag presence is not evidence of an actual cron invocation.
    directProviderAttempted:bufferReadState==="available"||
      bufferReadState==="partial"||bufferReadState==="unavailable",
    independentMetricoolPending:true,
    // A successful authenticated invocation is durable, but does not prove
    // it was launched by Vercel's scheduler rather than an authorized operator.
    latestAuthenticatedCronSuccess:cronReceiptResult.data[0]??null,
    requiresFirstScheduledRunVerification:true
  });
}

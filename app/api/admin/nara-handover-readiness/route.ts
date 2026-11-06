import {NextResponse} from "next/server";
import {createAdminSupabase,requireOwner} from "../../../../lib/admin";
import {createServerSupabase} from "../../../../lib/supabase-server";
import {consumeRateLimit} from "../../../../lib/rate-limit";
import {configuredTargets} from "../../../../lib/nara/publication-authoring";
import {readBufferFullInventory} from "../../../../lib/nara/buffer-full-inventory";
import {crosscheckBufferWithNaraQueue} from "../../../../lib/nara/buffer-queue-crosscheck";
import type {BufferQueueCrosscheck} from "../../../../lib/nara/buffer-queue-crosscheck";
import {auditBufferWeek} from "../../../../lib/nara/buffer-weekly-audit";
import {mexicoWeekStart} from "../../../../lib/nara/weekly-calendar";
import type {BufferWeekAudit} from "../../../../lib/nara/buffer-weekly-audit";
import {assessHandoverReadiness} from "../../../../lib/nara/handover-readiness";
import {summarizeConnectorSchedule} from "../../../../lib/nara/connector-schedule-summary";
import {buildHandoverChecklist} from "../../../../lib/nara/handover-checklist";
import type {BufferEvidence,HandoverStatus} from "../../../../lib/nara/handover-readiness";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const respond=(body:unknown,status=200)=>NextResponse.json(body,{
  status,headers:{"Cache-Control":"private, no-store"}
});
const hex=/^[a-f0-9]{24}$/;

/**
 * A READ-ONLY readiness diagnostic. It intentionally cannot attest or renew
 * a handover, switch publishers, create a job or contact Metricool directly.
 */
export async function GET() {
  if(process.env.GARCILOGA_NARA_QUEUE_ENABLED!=="1")
    return respond({error:"NOT_FOUND"},404);
  const supabase=await createServerSupabase();
  const {data:{user},error}=await supabase.auth.getUser();
  if(error||!user)return respond({error:"FORBIDDEN"},403);
  try{await requireOwner(user.id);}
  catch{return respond({error:"FORBIDDEN"},403);}
  const limited=await consumeRateLimit("nara-handover-readiness:"+user.id,8,300);
  if(!limited.allowed)return respond({error:"RATE_LIMITED"},429);

  const admin=createAdminSupabase();
  const [handoverResult,jobsResult,policyResult,observationsResult]=await Promise.all([
    admin.rpc("nara_queue_owner_handover_status",{p_actor:user.id}),
    admin.rpc("nara_queue_owner_list",{p_actor:user.id,p_limit:100}),
    admin.rpc("nara_queue_owner_get_autonomy",{p_actor:user.id}),
    admin.rpc("nara_connector_owner_latest",{p_actor:user.id,p_limit:100})
  ]);
  const {data,error:dbError}=handoverResult;
  if(jobsResult.error||!Array.isArray(jobsResult.data))
    return respond({error:"INTERNAL_QUEUE_UNAVAILABLE"},503);
  if(policyResult.error||!Array.isArray(policyResult.data)||
     observationsResult.error||!Array.isArray(observationsResult.data))
    return respond({error:"HANDOVER_DIAGNOSTIC_DATA_UNAVAILABLE"},503);
  const rows=Array.isArray(data)?data:[];
  if(dbError||rows.length!==1)return respond({error:"HANDOVER_STATE_UNAVAILABLE"},503);
  const status=rows[0] as HandoverStatus;
  if(!["chatgpt","backend"].includes(status.active_executor))
    return respond({error:"UNVERIFIED_EXECUTOR"},503);

  const organizationId=process.env.GARCILOGA_NARA_BUFFER_ORGANIZATION_ID||"";
  const channelId=process.env.GARCILOGA_NARA_BUFFER_CHANNEL_ID||"";
  const apiKey=process.env.GARCILOGA_NARA_BUFFER_API_KEY||"";
  const allowed=configuredTargets(process.env.GARCILOGA_NARA_ALLOWED_TARGETS)
    .find(t=>t.channel==="linkedin"&&t.provider==="buffer"&&
      t.accountId===channelId&&t.accountIdentity.startsWith("linkedin:"));
  const configured=process.env.GARCILOGA_NARA_BUFFER_READ_ENABLED==="1" &&
    hex.test(organizationId)&&hex.test(channelId)&&Boolean(apiKey)&&
    Boolean(allowed);
  let evidence:BufferEvidence|null=null;
  let weekly:readonly BufferWeekAudit[]|null=null;
  let crosscheck:BufferQueueCrosscheck|null=null;
  const now=new Date();
  if(configured&&allowed){
    try{
      const snapshot=await readBufferFullInventory({organizationId,channelId,apiKey});
      crosscheck=crosscheckBufferWithNaraQueue(
        snapshot,jobsResult.data,allowed.accountIdentity,now.toISOString()
      );
      weekly=[
        auditBufferWeek(snapshot,mexicoWeekStart(now),now.toISOString()),
        auditBufferWeek(snapshot,mexicoWeekStart(new Date(now.getTime()+7*86400_000)),now.toISOString())
      ];
      evidence={
        observedAt:snapshot.observedAt,
        accountIdentity:allowed.accountIdentity,
        channelId,
        totalPosts:snapshot.posts.length,
        scheduledPosts:snapshot.posts.filter(p=>p.status==="scheduled"||p.status==="sending").length,
        sentPosts:snapshot.posts.filter(p=>p.status==="sent").length,
        errorPosts:snapshot.posts.filter(p=>p.status==="error").length,
        truncated:!snapshot.complete || snapshot.posts.some(p=>
          (p.status==="scheduled"||p.status==="sending")&&!p.dueAt)
      };
    }catch{
      // No fallback to fabricated inventory or cached "no duplicates".
      evidence=null;
      crosscheck=null;
      weekly=null;
    }
  }
  const diagnostic=assessHandoverReadiness(
    status,evidence,now.toISOString(),configured,weekly,crosscheck
  );
  const connectorSummary=summarizeConnectorSchedule(
    observationsResult.data,now.toISOString()
  );
  const autonomyRows=policyResult.data;
  const policy=autonomyRows.length===1&&
    typeof autonomyRows[0]?.paid_spend_allowed==="boolean"&&
    typeof autonomyRows[0]?.enabled==="boolean"&&
    Array.isArray(autonomyRows[0]?.allowed_channels)
    ?{
      enabled:autonomyRows[0].enabled as boolean,
      paid_spend_allowed:autonomyRows[0].paid_spend_allowed as boolean,
      allowed_channels:autonomyRows[0].allowed_channels as string[]
    }:null;
  const checklist=buildHandoverChecklist(
    status,diagnostic,policy,connectorSummary,true
  );
  return respond({...diagnostic,checklist});
}

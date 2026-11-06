import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { createAdminSupabase, requireOwner } from "../../../../lib/admin";
import { consumeRateLimit } from "../../../../lib/rate-limit";
import { configuredTargets } from "../../../../lib/nara/publication-authoring";
import { planOrganicEditorial } from "../../../../lib/nara/editorial-intelligence";
import {extractEditorialEvidence} from "../../../../lib/nara/editorial-evidence";
import {mexicoWeekStart} from "../../../../lib/nara/weekly-calendar";
import {assessEditorialScheduling} from "../../../../lib/nara/editorial-scheduling-readiness";
import {findAttestedExternalCollisions} from "../../../../lib/nara/external-collision-advisory";
import {summarizeConnectorSchedule} from "../../../../lib/nara/connector-schedule-summary";
import {reconcileNaraDraftsWithExternal} from "../../../../lib/nara/phase2-draft-reconciliation";
import { readBufferPerformance, signalsFromBufferPerformance } from "../../../../lib/nara/buffer-performance";
import {naraVisualAssetUrl} from "../../../../lib/marketing/nara-organic-assets";
import type {EditorialSignal} from "../../../../lib/nara/editorial-intelligence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const response = (body: unknown, status = 200) =>
  NextResponse.json(body, {status,headers:{"Cache-Control":"private, no-store"}});

/** Owner-only overview; never writes a draft and never contacts a social network. */
export async function GET() {
  if (process.env.GARCILOGA_NARA_QUEUE_ENABLED !== "1")
    return response({error:"NOT_FOUND"},404);
  const supabase = await createServerSupabase();
  const {data:{user},error} = await supabase.auth.getUser();
  if (error || !user) return response({error:"FORBIDDEN"},403);
  try { await requireOwner(user.id); }
  catch { return response({error:"FORBIDDEN"},403); }
  const limit = await consumeRateLimit("nara-editorial-read:"+user.id,10,300);
  if (!limit.allowed) return response({error:"RATE_LIMITED"},429);

  const trustedTargets = configuredTargets(process.env.GARCILOGA_NARA_ALLOWED_TARGETS);
  const db = createAdminSupabase();
  const now=new Date();
  const currentWeek=mexicoWeekStart(now);
  const nextWeek=mexicoWeekStart(new Date(now.getTime()+7*86400_000));
  const [jobs,metrics,execution,weekly,nextWeekly,handover,autonomy,observations] = await Promise.all([
    db.rpc("nara_queue_owner_list",{p_actor:user.id,p_limit:50}),
    db.rpc("nara_queue_owner_metric_samples",{p_actor:user.id,p_limit:100}),
    db.rpc("nara_queue_owner_execution_state",{p_actor:user.id}),
    db.rpc("nara_editorial_owner_week",{p_actor:user.id,p_week_start:currentWeek}),
    db.rpc("nara_editorial_owner_week",{p_actor:user.id,p_week_start:nextWeek}),
    db.rpc("nara_queue_owner_handover_status",{p_actor:user.id}),
    db.rpc("nara_queue_owner_get_autonomy",{p_actor:user.id}),
    db.rpc("nara_connector_owner_latest",{p_actor:user.id,p_limit:100})
  ]);
  if (jobs.error || metrics.error || execution.error || weekly.error || nextWeekly.error ||
      handover.error || autonomy.error || observations.error)
    return response({error:"EDITORIAL_DATA_UNAVAILABLE"},503);
  const executorRows = Array.isArray(execution.data) ? execution.data : [];
  const executor = executorRows[0]?.active_executor;
  if (executor !== "chatgpt" && executor !== "backend")
    return response({error:"EXECUTOR_UNVERIFIED"},503);

  const handoverRows=Array.isArray(handover.data)?handover.data:[];
  if(handoverRows.length!==1)
    return response({error:"HANDOVER_STATE_UNAVAILABLE"},503);
  const delegationRows=Array.isArray(autonomy.data)?autonomy.data:[];
  const delegation=delegationRows[0]??null;
  const handoverState=handoverRows[0];
  const schedulingReadiness=assessEditorialScheduling({
    enabled:process.env.GARCILOGA_NARA_EDITORIAL_AUTOSCHEDULE_ENABLED==="1",
    draftsEnabled:process.env.GARCILOGA_NARA_EDITORIAL_DRAFTS_ENABLED==="1",
    planEnabled:process.env.GARCILOGA_NARA_EDITORIAL_PLAN_ENABLED==="1",
    activePublisher:executor,
    backendReady:handoverState.backend_ready===true,
    policyEnabled:delegation?.enabled===true,
    paidSpendAllowed:delegation?.paid_spend_allowed!==false,
    linkedinAllowed:Array.isArray(delegation?.allowed_channels)&&
      delegation.allowed_channels.includes("linkedin"),
    bufferTargetConfigured:trustedTargets.some(t=>t.provider==="buffer"&&
      t.channel==="linkedin"&&
      t.accountId===process.env.GARCILOGA_NARA_BUFFER_CHANNEL_ID),
    handoverAttested:handoverState.handover_attested===true,
    evidenceWeek:handoverState.evidence_week??null,
    evidenceValidUntil:handoverState.evidence_valid_until??null,
    declaredExternalPosts:typeof handoverState.external_weekly_posts==="number"
      ?handoverState.external_weekly_posts:null,
    nextWeek,observedAt:now.toISOString()
  });

  if(!Array.isArray(jobs.data)||!Array.isArray(observations.data))
    return response({error:"EXTERNAL_OBSERVATIONS_UNAVAILABLE"},503);
  const externalCollisionAudit=findAttestedExternalCollisions(
    jobs.data,observations.data,20,now.toISOString()
  );
  const connectorScheduleSummary=summarizeConnectorSchedule(
    observations.data,now.toISOString()
  );
  // Phase 2: compare each internal draft to the latest attested provider rows.
  // The result is advisory only, never an authorization for publication.
  const phase2Reconciliation=reconcileNaraDraftsWithExternal(
    jobs.data,observations.data,now.toISOString()
  );
  const {history,signals}=extractEditorialEvidence(jobs.data,metrics.data);
  let bufferPerformanceStatus:
    "disabled" | "not_configured" | "available" | "partial" | "unavailable" = "disabled";
  let liveBufferSignals: EditorialSignal[] = [];
  let liveBufferPostCount = 0;
  if (process.env.GARCILOGA_NARA_BUFFER_PERFORMANCE_ENABLED === "1") {
    const organizationId = process.env.GARCILOGA_NARA_BUFFER_ORGANIZATION_ID ?? "";
    const channelId = process.env.GARCILOGA_NARA_BUFFER_CHANNEL_ID ?? "";
    const apiKey = process.env.GARCILOGA_NARA_BUFFER_API_KEY ?? "";
    const selected = trustedTargets.find(t=>t.provider==="buffer" &&
      t.channel==="linkedin" && t.accountId===channelId);
    if (!selected || !apiKey || !/^[a-f0-9]{24}$/.test(organizationId)) {
      bufferPerformanceStatus = "not_configured";
    } else {
      try {
        const snapshot = await readBufferPerformance({organizationId,channelId,apiKey});
        liveBufferSignals = signalsFromBufferPerformance(snapshot,selected);
        liveBufferPostCount = snapshot.posts.length;
        bufferPerformanceStatus = snapshot.truncated ? "partial" : "available";
      } catch {
        // Never echo provider errors or secrets to a client.
        bufferPerformanceStatus = "unavailable";
      }
    }
  }
  const verifiedSignals = liveBufferSignals.length
    ? [...signals.filter(s=>s.source!=="buffer"),...liveBufferSignals]
    : signals;
  const plan = planOrganicEditorial({
    targets:trustedTargets,history,signals:verifiedSignals,
    at:new Date().toISOString(),maxIdeas:3
  });
  // UI proposals do not prove a channel is free to publish. The existing
  // ChatGPT marketing autopilot is the ONLY authorized live sender.
  const ideasWithAssets=plan.ideas.map(idea=>({
    ...idea,
    staticImage:{
      statement:naraVisualAssetUrl({topic:idea.topic,locale:idea.locale,
        channel:idea.channel,variant:"statement"}),
      question:naraVisualAssetUrl({topic:idea.topic,locale:idea.locale,
        channel:idea.channel,variant:"question"}),
      path:naraVisualAssetUrl({topic:idea.topic,locale:idea.locale,
        channel:idea.channel,variant:"path"})
    },
    verticalVideoScenes:{
      statement:naraVisualAssetUrl({topic:idea.topic,locale:idea.locale,
        channel:"tiktok",variant:"statement"}),
      question:naraVisualAssetUrl({topic:idea.topic,locale:idea.locale,
        channel:"tiktok",variant:"question"}),
      path:naraVisualAssetUrl({topic:idea.topic,locale:idea.locale,
        channel:"tiktok",variant:"path"})
    },
    imageReady:true,
    videoReady:false
  }));
  return response({...plan,ideas:ideasWithAssets,
    configuredTargets:trustedTargets.length,
    currentWeek,
    savedWeeklyIdeas:Array.isArray(weekly.data)?weekly.data:[],
    nextWeek,
    preparedNextWeekIdeas:Array.isArray(nextWeekly.data)?nextWeekly.data:[],
    activePublisher:executor,
    schedulingReadiness,
    externalCollisionAudit,connectorScheduleSummary,phase2Reconciliation,
    bufferPerformanceStatus, liveBufferPostCount,
    liveBufferSignals:liveBufferSignals.length,
    requiresExternalReconciliation:true,
    published:false
  });
}

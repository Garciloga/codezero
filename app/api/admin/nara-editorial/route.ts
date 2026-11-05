import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { createAdminSupabase, requireOwner } from "../../../../lib/admin";
import { consumeRateLimit } from "../../../../lib/rate-limit";
import { configuredTargets } from "../../../../lib/nara/publication-authoring";
import { planOrganicEditorial, inferEditorialTopic } from "../../../../lib/nara/editorial-intelligence";
import { readBufferPerformance, signalsFromBufferPerformance } from "../../../../lib/nara/buffer-performance";
import {naraVisualAssetUrl} from "../../../../lib/marketing/nara-organic-assets";
import type { EditorialHistory, EditorialSignal } from "../../../../lib/nara/editorial-intelligence";
import type { Target } from "../../../../lib/nara/publication-authoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const response = (body: unknown, status = 200) =>
  NextResponse.json(body, {status,headers:{"Cache-Control":"private, no-store"}});
const channels = new Set(["linkedin","facebook","instagram","tiktok"]);
const signalTopics = new Set(["decisions","teams","growth","talent"]);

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
  const [jobs,metrics,execution] = await Promise.all([
    db.rpc("nara_queue_owner_list",{p_actor:user.id,p_limit:50}),
    db.rpc("nara_queue_owner_metric_samples",{p_actor:user.id,p_limit:100}),
    db.rpc("nara_queue_owner_execution_state",{p_actor:user.id})
  ]);
  if (jobs.error || metrics.error || execution.error)
    return response({error:"EDITORIAL_DATA_UNAVAILABLE"},503);
  const executorRows = Array.isArray(execution.data) ? execution.data : [];
  const executor = executorRows[0]?.active_executor;
  if (executor !== "chatgpt" && executor !== "backend")
    return response({error:"EXECUTOR_UNVERIFIED"},503);

  const history: EditorialHistory[] = [];
  for(const raw of Array.isArray(jobs.data) ? jobs.data : []) {
    const job = raw as Record<string,unknown>;
    const topic = typeof job.preview_text==="string"
      ? inferEditorialTopic(job.preview_text) : null;
    if(!topic || !channels.has(String(job.channel)) ||
       typeof job.due_at!=="string" ||
       !Number.isFinite(Date.parse(job.due_at))) continue;
    history.push({
      topic,channel:job.channel as Target["channel"],date:job.due_at
    });
  }
  history.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));

  const signals: EditorialSignal[] = [];
  for(const raw of Array.isArray(metrics.data) ? metrics.data : []) {
    const item = raw as Record<string,unknown>;
    const impressions = Number(item.impressions);
    const interactions = Number(item.interactions);
    const channel = String(item.channel);
    const topic = String(item.topic);
    const provider = String(item.provider);
    if(!channels.has(channel) || !signalTopics.has(topic) ||
       !["buffer","metricool"].includes(provider) ||
       typeof item.observed_at!=="string" ||
       !Number.isSafeInteger(impressions) || !Number.isSafeInteger(interactions))
      continue;
    signals.push({
      source:provider as EditorialSignal["source"],
      channel:channel as EditorialSignal["channel"],
      topic:topic as EditorialSignal["topic"],
      impressions,interactions,observedAt:item.observed_at
    });
  }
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
    activePublisher:executor,
    bufferPerformanceStatus, liveBufferPostCount,
    liveBufferSignals:liveBufferSignals.length,
    requiresExternalReconciliation:true,
    published:false
  });
}

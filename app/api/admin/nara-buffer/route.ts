import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { requireOwner } from "../../../../lib/admin";
import { consumeRateLimit } from "../../../../lib/rate-limit";
import { configuredTargets } from "../../../../lib/nara/publication-authoring";
import { readBufferPosts } from "../../../../lib/nara/buffer-readonly";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const response = (data: unknown, status = 200) =>
  NextResponse.json(data, {status, headers: {"Cache-Control":"private, no-store"}});
const hex = /^[a-f0-9]{24}$/;

/**
 * Read-only owner gateway to Buffer. The ChatGPT Buffer connection is NOT
 * automatically available to this Next.js app. A distinct API key must be
 * configured server-side before this gateway is usable.
 */
export async function GET() {
  if (process.env.GARCILOGA_NARA_QUEUE_ENABLED !== "1") {
    return response({error:"NOT_FOUND"},404);
  }
  const server = await createServerSupabase();
  const {data:{user},error:sessionError} = await server.auth.getUser();
  if (!user || sessionError) return response({error:"FORBIDDEN"},403);
  try { await requireOwner(user.id); }
  catch { return response({error:"FORBIDDEN"},403); }

  const limit = await consumeRateLimit("nara-buffer-read:" + user.id, 10, 300);
  if (!limit.allowed) return response({error:"RATE_LIMITED"},429);
  if (process.env.GARCILOGA_NARA_BUFFER_READ_ENABLED !== "1") {
    return response({configured:false,reason:"READ_ONLY_GATEWAY_DISABLED"});
  }
  const apiKey = process.env.GARCILOGA_NARA_BUFFER_API_KEY || "";
  const organizationId = process.env.GARCILOGA_NARA_BUFFER_ORGANIZATION_ID || "";
  const channelId = process.env.GARCILOGA_NARA_BUFFER_CHANNEL_ID || "";
  if (!hex.test(organizationId) || !hex.test(channelId) || !apiKey) {
    return response({configured:false,reason:"SERVER_CREDENTIALS_NOT_CONFIGURED"});
  }
  const targets = configuredTargets(process.env.GARCILOGA_NARA_ALLOWED_TARGETS);
  if (!targets.some(t=>t.provider==="buffer" && t.channel==="linkedin" &&
    t.accountId===channelId && t.accountIdentity.startsWith("linkedin:"))) {
    return response({configured:false,reason:"CHANNEL_NOT_ALLOWLISTED"});
  }
  try {
    const snapshot = await readBufferPosts({organizationId,channelId,apiKey});
    return response({configured:true,snapshot});
  } catch {
    // Do not echo provider errors or keys. No retries on unexpected failures.
    return response({error:"BUFFER_READ_UNAVAILABLE"},503);
  }
}

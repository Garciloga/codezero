import { workspaceUser } from "../../../../../lib/workspace-server";
import { trustedWorkspaceMutation } from "../../../../../lib/workspace-sandbox";
import { consumeRateLimit } from "../../../../../lib/rate-limit";
import { internalTutorConfig, internalDailyBucket, INTERNAL_TUTOR_DAILY_ATTEMPT_LIMIT }
  from "../../../../../lib/tutor-internal-policy";
import { makeInternalTutorDraft } from "../../../../../lib/tutor-internal-fixtures";
import { callInternalTutorProvider } from "../../../../../lib/tutor-internal-provider";

export const maxDuration = 30;
export async function POST(req: Request) {
  const reply=(status:number, error:string, extra:Record<string,unknown>={}) =>
    Response.json({error,...extra},{status,headers:{"Cache-Control":"private, no-store"}});
  // The OFF gate runs before reading session, body, quota or provider configuration.
  if (process.env.GARCILOGA_TUTOR_INTERNAL_PREVIEW!=="1") return reply(404,"NOT_FOUND");
  if (!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL)) return reply(403,"INVALID_ORIGIN");
  const session=await workspaceUser();
  if (!session || session.profile?.status!=="active") return reply(404,"NOT_FOUND");
  const provider=internalTutorConfig(process.env,session.user.id);
  if (!provider) return reply(404,"NOT_FOUND");
  // This endpoint accepts scenario identifiers ONLY. No custom prompts,
  // learner identifiers, workplace data or lessons reach free-tier providers.
  const raw=await req.text();
  if (raw.length>512) return reply(413,"INVALID_REQUEST");
  let body:unknown;try{body=JSON.parse(raw);}catch{return reply(400,"INVALID_REQUEST");}
  if (!body || typeof body!=="object" || Array.isArray(body)) return reply(400,"INVALID_REQUEST");
  const input=body as Record<string,unknown>;
  if (Object.keys(input).join(",")!=="scenario" || typeof input.scenario!=="string")
    return reply(400,"INVALID_REQUEST");
  const draft=makeInternalTutorDraft(input.scenario);
  if (!draft) return reply(400,"INVALID_SCENARIO");
  try {
    // An ATTEMPT cap, not a charge or billable Tutor monthly quota. An error
    // still counts as an attempt to prevent free-tier exhaustion and retry loops.
    const bucket=internalDailyBucket(session.user.id,new Date());
    const rate=await consumeRateLimit(bucket,INTERNAL_TUTOR_DAILY_ATTEMPT_LIMIT,86400);
    if (!rate.allowed) return reply(429,"INTERNAL_DAILY_ATTEMPT_LIMIT",{
      retryAfterSeconds:rate.retry_after_seconds
    });
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    try {
      const result=await callInternalTutorProvider(draft,provider,{signal:controller.signal});
      if (result.status==="rate_limited") return reply(429,"PROVIDER_RATE_LIMITED");
      if (result.status!=="complete") return reply(503,"AI_TEMPORARILY_UNAVAILABLE");
      return Response.json({scenario:input.scenario,answer:result.answer,mode:"synthetic-internal-only"},
        {headers:{"Cache-Control":"private, no-store"}});
    } finally {clearTimeout(timer);}
  } catch {
    return reply(503,"AI_TEMPORARILY_UNAVAILABLE");
  }
}

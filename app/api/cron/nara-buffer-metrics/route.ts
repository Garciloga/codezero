import {createHmac,timingSafeEqual} from "node:crypto";
import {NextResponse} from "next/server";
import {createAdminSupabase} from "../../../../lib/admin";
import {configuredTargets} from "../../../../lib/nara/publication-authoring";
import {readBufferPerformance} from "../../../../lib/nara/buffer-performance";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const result=(data:unknown,status=200)=>NextResponse.json(data,{
  status,headers:{"Cache-Control":"private, no-store"}
});
/** Vercel cron sends a GET with Authorization: Bearer CRON_SECRET. */
function authorized(request:Request):boolean{
  const secret=process.env.CRON_SECRET;
  if(!secret||secret.length<32)return false;
  const expected=createHmac("sha256",secret).update("nara-buffer-metrics-cron").digest();
  const header=request.headers.get("authorization")??"";
  if(!header.startsWith("Bearer "))return false;
  const provided=header.slice("Bearer ".length);
  if(provided.length!==secret.length)return false;
  const actual=createHmac("sha256",provided).update("nara-buffer-metrics-cron").digest();
  return timingSafeEqual(expected,actual);
}
/**
 * Server-only scheduled metric refresh. It cannot create or publish a post.
 * Not attached to Vercel crons automatically; a deliberate setup is needed
 * once the Buffer personal API key and QA are validated.
 */
export async function GET(request:Request){
  if(process.env.GARCILOGA_NARA_QUEUE_ENABLED!=="1"||
     process.env.GARCILOGA_NARA_BUFFER_PERFORMANCE_ENABLED!=="1"||
     process.env.GARCILOGA_NARA_BUFFER_METRICS_INGEST_ENABLED!=="1")
    return result({error:"NOT_FOUND"},404);
  if(!authorized(request))return result({error:"FORBIDDEN"},403);
  const organizationId=process.env.GARCILOGA_NARA_BUFFER_ORGANIZATION_ID||"";
  const channelId=process.env.GARCILOGA_NARA_BUFFER_CHANNEL_ID||"";
  const apiKey=process.env.GARCILOGA_NARA_BUFFER_API_KEY||"";
  const target=configuredTargets(process.env.GARCILOGA_NARA_ALLOWED_TARGETS)
    .find(t=>t.provider==="buffer"&&t.channel==="linkedin"&&
      t.accountId===channelId&&t.accountIdentity.startsWith("linkedin:"));
  if(!target || !apiKey || !/^[a-f0-9]{24}$/.test(organizationId) ||
     !/^[a-f0-9]{24}$/.test(channelId))
    return result({error:"PROVIDER_NOT_CONFIGURED"},503);
  try{
    const snapshot=await readBufferPerformance({organizationId,channelId,apiKey});
    const records=snapshot.posts.filter(p=>p.hasUsableRankingSignal&&
      p.topic!==null&&p.impressions!==null&&p.interactions!==null&&
      p.metricsUpdatedAt!==null
    ).slice(0,50).map(p=>({
      external_post_id:p.externalPostId,topic:p.topic,
      impressions:p.impressions,interactions:p.interactions,
      observed_at:p.metricsUpdatedAt
    }));
    // A complete provider inventory is NOT inferred from this metrics read.
    const {data,error}=await createAdminSupabase().rpc(
      "nara_record_buffer_metric_samples",{
        p_account_identity:target.accountIdentity,p_records:records
      }
    );
    if(error)return result({error:"METRIC_STORAGE_FAILED"},503);
    return result({
      success:true,readOnly:true,publisher:"chatgpt",
      provider:"buffer",metricPostsAccepted:records.length,
      samplesInserted:data??0,truncated:snapshot.truncated,
      crossProviderCoverageComplete:false,published:false
    });
  }catch{
    return result({error:"BUFFER_METRIC_SYNC_UNAVAILABLE"},503);
  }
}

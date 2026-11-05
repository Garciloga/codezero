import {getServerUser} from '../../../../../../../lib/supabase-server';
import {requireOwner,createAdminSupabase} from '../../../../../../../lib/admin';
import {supportSession} from '../../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../../lib/security';
import {boundedJson} from '../../../../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../../../../lib/rate-limit';
import {requireMetaConfig} from '../../../../../../../lib/nara-copilot/meta-oauth-server';
import {assessMetaDraftConnection} from '../../../../../../../lib/nara-copilot/meta-drafts.mjs';
import {normalizeEditorialDecision,canReviewMetaDraft} from '../../../../../../../lib/nara-copilot/meta-editorial.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow'};
const reply=(error:string,status:number)=>Response.json({error,canPublish:false,published:false},{status,headers});
const QA_HOST='https://nara-qa.garciloga.com';
const QA_DATABASE='https://lfbviwinvgcydgcpfezp.supabase.co';

/** Owner-only editorial review. Approved means HELD, never published or queued for dispatch. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return reply('UNTRUSTED_ORIGIN',403);
 if(new URL(req.url).origin!==QA_HOST||process.env.VERCEL_ENV!=='preview'||
    process.env.NEXT_PUBLIC_SUPABASE_URL!==QA_DATABASE||
    !requireMetaConfig(req.url))return reply('QA_ONLY',503);
 const {data:{user},error:authError}=await getServerUser();
 if(authError||!user||await supportSession())return reply('UNAUTHORIZED',401);
 try{await requireOwner(user.id);}catch{return reply('FORBIDDEN',403);}
 try{const limited=await consumeRateLimit('nara-editorial-review:'+user.id,30,3600);
  if(!limited.allowed)return reply('RATE_LIMIT',429);
 }catch{return reply('RATE_LIMIT_UNAVAILABLE',503);}
 let raw:unknown;
 try{raw=await boundedJson(req,1300);}catch{return reply('INVALID_BODY',400);}
 const validation=normalizeEditorialDecision(raw);
 if(!validation.valid||!validation.normalized)
  return Response.json({error:'INVALID_REVIEW',issues:validation.issues,
    canPublish:false,published:false},{status:400,headers});
 const input=validation.normalized;
 const admin=createAdminSupabase();
 const {data:draft,error:draftError}=await admin.from('nara_social_post_drafts')
   .select('id,network,status,scheduled_at,selected_page_id,selected_ig_id')
   .eq('actor_user_id',user.id).eq('id',input.id).maybeSingle();
 if(draftError)return reply('EDITORIAL_STORAGE_UNAVAILABLE',503);
 if(!draft)return reply('DRAFT_NOT_FOUND',404);
 // Atomic SQL RPC verifies the status again under row lock (including idempotent retries).
 if(input.decision==='approved_hold'&&draft.status==='pending_review'){
  const {data:connection,error:metaError}=await admin.from('nara_social_connections')
    .select('status,selected_networks,selected_page_id,selected_ig_id,permissions_verified_at,token_expires_at')
    .eq('actor_user_id',user.id).eq('provider','meta').maybeSingle();
  if(metaError)return reply('META_CONNECTION_UNAVAILABLE',503);
  const blocked=assessMetaDraftConnection(connection,draft.network);
  if(blocked)return reply(blocked,409);
  if(connection?.selected_page_id!==draft.selected_page_id ||
     (draft.network==='instagram'&&connection?.selected_ig_id!==draft.selected_ig_id))
    return reply('META_SELECTION_CHANGED',409);
  if(Date.parse(draft.scheduled_at)<=Date.now()+15*60*1000)
    return reply('TARGET_DATE_TOO_SOON',409);
 }
 // No draft row may be approved twice, promoted after rejection, or edited after cancellation.
 if(!canReviewMetaDraft(draft.status,input.decision)){
  // Read existing decision via the transaction RPC to support exact idempotent replay.
  // The function can only return an original response or a state conflict.
 }
 const {data:result,error:reviewError}=await admin.rpc('nara_editorial_transition_qa',{
  p_actor:user.id,p_draft:input.id,p_action:input.decision,
  p_key:input.idempotencyKey,p_reason:input.reason,
 });
 if(reviewError)return reply('EDITORIAL_STORAGE_UNAVAILABLE',503);
 if(!result||typeof result!=='object'||result.ok!==true){
  const code=typeof result?.code==='string'?result.code:'REVIEW_STATE_CONFLICT';
  const status=code==='DRAFT_NOT_FOUND'?404:409;
  return reply(code,status);
 }
 return Response.json({
  reviewed:true,status:result.status,idempotentReplay:result.idempotentReplay===true,
  canPublish:false,published:false,dispatchEnabled:false,
 },{headers});
}

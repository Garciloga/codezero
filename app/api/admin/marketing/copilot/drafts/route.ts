import {createHash} from 'node:crypto';
import {getServerUser} from '../../../../../../lib/supabase-server';
import {requireOwner,createAdminSupabase} from '../../../../../../lib/admin';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {boundedJson} from '../../../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {requireMetaConfig} from '../../../../../../lib/nara-copilot/meta-oauth-server';
import {normalizeMetaDraft,assessMetaDraftConnection,safeMetaDraft} from '../../../../../../lib/nara-copilot/meta-drafts.mjs';
import {safeEditorialEvent} from '../../../../../../lib/nara-copilot/meta-editorial.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow'};
const fields='id,network,caption,media_url,scheduled_at,status,created_at,updated_at,payload_hash';
const QA_ORIGIN='https://nara-qa.garciloga.com';
const QA_DB='https://lfbviwinvgcydgcpfezp.supabase.co';
const reply=(error:string,status:number)=>Response.json({error,canPublish:false},{status,headers});

/** Fail closed even if copied to main: writes only on isolated QA host & DB. */
function allowQa(req:Request){
 return new URL(req.url).origin===QA_ORIGIN&&
  process.env.VERCEL_ENV==='preview'&&process.env.NEXT_PUBLIC_SUPABASE_URL===QA_DB&&
  !!requireMetaConfig(req.url);
}
type OwnerResult={ok:true;user:{id:string}}|{ok:false;error:string;status:number};
async function owner(req:Request):Promise<OwnerResult>{
 if(!allowQa(req))return {ok:false,error:'QA_ONLY',status:503};
 const {data:{user},error}=await getServerUser();
 if(error||!user||await supportSession())return {ok:false,error:'UNAUTHORIZED',status:401};
 try{await requireOwner(user.id);}
 catch{return {ok:false,error:'FORBIDDEN',status:403};}
 return {ok:true,user:{id:user.id}};
}

/** Lists private QA review drafts. Absolutely no secret columns or public posting. */
export async function GET(req:Request){
 const verified=await owner(req);
 if(!verified.ok)return reply(verified.error,verified.status);
 try{
  const rate=await consumeRateLimit('nara-meta-drafts-read:'+verified.user.id,60,600);
  if(!rate.allowed)return reply('RATE_LIMIT',429);
 }catch{return reply('RATE_LIMIT_UNAVAILABLE',503);}
 const {data,error}=await createAdminSupabase().from('nara_social_post_drafts')
   .select(fields).eq('actor_user_id',verified.user.id)
   .order('created_at',{ascending:false}).limit(30);
 if(error)return reply('DRAFT_STORAGE_UNAVAILABLE',503);
 const ids=(data||[]).map(row=>row.id);
 let events:unknown[]=[];
 if(ids.length){
  const {data:history,error:historyError}=await createAdminSupabase()
   .from('nara_social_post_draft_events')
   .select('id,draft_id,action,from_status,to_status,review_note,occurred_at')
   .eq('actor_user_id',verified.user.id).in('draft_id',ids)
   .order('occurred_at',{ascending:false}).limit(120);
  if(historyError)return reply('EDITORIAL_HISTORY_UNAVAILABLE',503);
  events=(history||[]).map(safeEditorialEvent);
 }
 return Response.json({drafts:(data||[]).map(safeMetaDraft),events,
  canPublish:false,dispatchEnabled:false},{headers});
}

/** Only stores owner-reviewed intent; no queue runner, Meta mutations or scheduling worker. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return reply('UNTRUSTED_ORIGIN',403);
 const verified=await owner(req);
 if(!verified.ok)return reply(verified.error,verified.status);
 try{
  const rate=await consumeRateLimit('nara-meta-drafts-write:'+verified.user.id,20,3600);
  if(!rate.allowed)return reply('RATE_LIMIT',429);
 }catch{return reply('RATE_LIMIT_UNAVAILABLE',503);}
 let body:unknown;
 try{body=await boundedJson(req,7000);}
 catch{return reply('INVALID_BODY',400);}
 const checked=normalizeMetaDraft(body);
 if(!checked.valid||!checked.normalized)
  return Response.json({error:'INVALID_DRAFT',issues:checked.issues,canPublish:false},{status:400,headers});
 const input=checked.normalized;
 const admin=createAdminSupabase();
 const {data:connection,error:connError}=await admin.from('nara_social_connections')
  .select('status,selected_networks,selected_page_id,selected_ig_id,permissions_verified_at,token_expires_at')
  .eq('actor_user_id',verified.user.id).eq('provider','meta').maybeSingle();
 if(connError)return reply('META_CONNECTION_UNAVAILABLE',503);
 if(!connection)return reply('META_SELECTION_REQUIRED',409);
 const rejection=assessMetaDraftConnection(connection,input.network);
 if(rejection)return reply(rejection,409);
 // Stable retry fingerprint. A repeated idempotency key cannot silently change content.
 const payloadHash=createHash('sha256').update(JSON.stringify({
  network:input.network,caption:input.caption,mediaUrl:input.mediaUrl,
  scheduledAt:input.scheduledAt,pageId:connection.selected_page_id,
  instagramId:input.network==='instagram'?connection.selected_ig_id:null,
 })).digest('hex');
 const record={
  actor_user_id:verified.user.id,provider:'meta',network:input.network,
  selected_page_id:connection.selected_page_id,
  selected_ig_id:input.network==='instagram'?connection.selected_ig_id:null,
  caption:input.caption,media_url:input.mediaUrl,scheduled_at:input.scheduledAt,
  idempotency_key:input.idempotencyKey,payload_hash:payloadHash,
  status:'pending_review',
 };
 const {data:created,error}=await admin.from('nara_social_post_drafts')
   .insert(record).select(fields).maybeSingle();
 if(error){
  if(error.code!=='23505')return reply('DRAFT_STORAGE_UNAVAILABLE',503);
  const {data:existing,error:readError}=await admin.from('nara_social_post_drafts')
   .select(fields).eq('actor_user_id',verified.user.id)
   .eq('idempotency_key',input.idempotencyKey).maybeSingle();
  if(readError||!existing)return reply('DRAFT_STORAGE_UNAVAILABLE',503);
  if(existing.payload_hash!==payloadHash)return reply('IDEMPOTENCY_CONFLICT',409);
  return Response.json({saved:true,idempotentReplay:true,
   draft:safeMetaDraft(existing),canPublish:false,published:false},{headers});
 }
 if(!created)return reply('DRAFT_STORAGE_UNAVAILABLE',503);
 return Response.json({saved:true,idempotentReplay:false,draft:safeMetaDraft(created),
   canPublish:false,published:false},{status:201,headers});
}

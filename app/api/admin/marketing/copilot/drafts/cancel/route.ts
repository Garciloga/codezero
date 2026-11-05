import {getServerUser} from '../../../../../../../lib/supabase-server';
import {requireOwner,createAdminSupabase} from '../../../../../../../lib/admin';
import {supportSession} from '../../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../../lib/security';
import {boundedJson} from '../../../../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../../../../lib/rate-limit';
import {requireMetaConfig} from '../../../../../../../lib/nara-copilot/meta-oauth-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow'};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const reply=(error:string,status:number)=>Response.json({error,canPublish:false},{status,headers});
/** Idempotent review cancellation. Does not contact Meta, schedule or publish content. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return reply('UNTRUSTED_ORIGIN',403);
 if(new URL(req.url).origin!=='https://nara-qa.garciloga.com'||
    process.env.VERCEL_ENV!=='preview'||
    process.env.NEXT_PUBLIC_SUPABASE_URL!=='https://lfbviwinvgcydgcpfezp.supabase.co'||
    !requireMetaConfig(req.url))return reply('QA_ONLY',503);
 const {data:{user},error:authError}=await getServerUser();
 if(authError||!user||await supportSession())return reply('UNAUTHORIZED',401);
 try{await requireOwner(user.id);}catch{return reply('FORBIDDEN',403);}
 try{const rate=await consumeRateLimit('nara-meta-drafts-cancel:'+user.id,30,3600);
  if(!rate.allowed)return reply('RATE_LIMIT',429);
 }catch{return reply('RATE_LIMIT_UNAVAILABLE',503);}
 let body:unknown;
 try{body=await boundedJson(req,512);}catch{return reply('INVALID_BODY',400);}
 if(!body||typeof body!=='object'||Array.isArray(body)||!('id' in body)||
    typeof body.id!=='string'||!UUID.test(body.id))return reply('INVALID_BODY',400);
 const id=body.id;
 const db=createAdminSupabase();
 const {data,error}=await db.from('nara_social_post_drafts')
  .update({status:'cancelled',updated_at:new Date().toISOString()})
  .eq('actor_user_id',user.id).eq('id',id).eq('status','pending_review')
  .select('id').maybeSingle();
 if(error)return reply('DRAFT_STORAGE_UNAVAILABLE',503);
 if(!data){
  const {data:existing,error:readError}=await db.from('nara_social_post_drafts')
   .select('status').eq('actor_user_id',user.id).eq('id',id).maybeSingle();
  if(readError)return reply('DRAFT_STORAGE_UNAVAILABLE',503);
  if(!existing)return reply('DRAFT_NOT_FOUND',404);
  if(existing.status!=='cancelled')return reply('DRAFT_STATUS_CONFLICT',409);
 }
 return Response.json({cancelled:true,id,canPublish:false,published:false},{headers});
}

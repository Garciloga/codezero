import {getServerUser} from '../../../../../../../lib/supabase-server';
import {requireOwner,createAdminSupabase} from '../../../../../../../lib/admin';
import {supportSession} from '../../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../../lib/rate-limit';
import {requireMetaConfig,newMetaState,prepareMetaUrl,META_OAUTH_TTL_MS} from '../../../../../../../lib/nara-copilot/meta-oauth-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow'};
/** User-initiated, owner-scoped OAuth start. No tokens are requested or stored on this endpoint. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return Response.json({error:'UNTRUSTED_ORIGIN'},{status:403,headers});
 const {data:{user},error:authError}=await getServerUser();
 if(authError||!user||await supportSession())return Response.json({error:'UNAUTHORIZED'},{status:401,headers});
 try{await requireOwner(user.id);}catch{return Response.json({error:'FORBIDDEN'},{status:403,headers});}
 const config=requireMetaConfig(req.url);
 if(!config)return Response.json({error:'META_NOT_CONFIGURED'},{status:503,headers});
 let rate;
 try{rate=await consumeRateLimit('nara-meta-oauth:'+user.id,4,3600);}
 catch{return Response.json({error:'RATE_LIMIT_UNAVAILABLE'},{status:503,headers});}
 if(!rate.allowed)return Response.json({error:'RATE_LIMIT'},{status:429,headers});
 const {value,hash}=newMetaState();
 const db=createAdminSupabase();
 const {error}=await db.from('nara_social_oauth_attempts').insert({
  actor_user_id:user.id,provider:'meta',state_hash:hash,status:'pending',
  expires_at:new Date(Date.now()+META_OAUTH_TTL_MS).toISOString(),
 });
 // Fail closed if persistent one-time state is not installed and verified.
 if(error)return Response.json({error:'OAUTH_STATE_STORE_UNAVAILABLE'},{status:503,headers});
 return Response.redirect(prepareMetaUrl(config,value),303);
}

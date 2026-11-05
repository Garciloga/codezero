import {getServerUser} from '../../../../../../../lib/supabase-server';
import {requireOwner,createAdminSupabase} from '../../../../../../../lib/admin';
import {supportSession} from '../../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../../lib/rate-limit';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow'};
/** Local disconnection erases saved credentials; revoke app access at Meta separately. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return Response.json({error:'UNTRUSTED_ORIGIN'},{status:403,headers});
 const {data:{user},error:authError}=await getServerUser();
 if(authError||!user||await supportSession())return Response.json({error:'UNAUTHORIZED'},{status:401,headers});
 try{await requireOwner(user.id);}catch{return Response.json({error:'FORBIDDEN'},{status:403,headers});}
 try{const rate=await consumeRateLimit('nara-meta-revoke:'+user.id,6,3600);
  if(!rate.allowed)return Response.json({error:'RATE_LIMIT'},{status:429,headers});
 }catch{return Response.json({error:'RATE_LIMIT_UNAVAILABLE'},{status:503,headers});}
 const db=createAdminSupabase();
 const {data,error}=await db.from('nara_social_connections')
  .update({
   status:'revoked',token_ciphertext:null,token_iv:null,token_tag:null,token_expires_at:null,
   page_token_ciphertext:null,page_token_iv:null,page_token_tag:null,selected_page_id:null,
   selected_page_name:null,selected_ig_id:null,selected_networks:[],permissions_verified_at:null,
   scopes_requested:[],updated_at:new Date().toISOString(),
  })
  .eq('actor_user_id',user.id).eq('provider','meta')
  .in('status',['pending_page_selection','pending_publish_review','active'])
  .select('id,status,token_ciphertext,page_token_ciphertext').maybeSingle();
 if(error)return Response.json({error:'DISCONNECT_FAILED'},{status:503,headers});
 if(!data)return Response.json({error:'NO_ACTIVE_CONNECTION'},{status:409,headers});
 if(data.status!=='revoked'||data.token_ciphertext||data.page_token_ciphertext)
  return Response.json({error:'DISCONNECT_NOT_VERIFIED'},{status:503,headers});
 return Response.json({disconnected:true,provider:'meta',
  note:'Acceso local borrado. Para revocar también la autorización en Meta, utiliza los ajustes de integraciones de tu cuenta.',
  canPublish:false},{headers});
}

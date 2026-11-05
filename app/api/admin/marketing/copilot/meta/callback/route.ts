import {getServerUser} from '../../../../../../../lib/supabase-server';
import {requireOwner,createAdminSupabase} from '../../../../../../../lib/admin';
import {supportSession} from '../../../../../../../lib/support-session';
import {requireMetaConfig,metaStateHash,fetchMetaUserToken,sealMetaToken} from '../../../../../../../lib/nara-copilot/meta-oauth-server';
import {validOAuthState,validMetaAuthorizationCode} from '../../../../../../../lib/nara-copilot/meta-connection.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow'};
const dashboard='/admin/marketing/copilot';
const redirect=(origin:string,status:string)=>Response.redirect(new URL(dashboard+'?meta='+status,origin),303);

/** One-time OAuth callback; never displays access tokens, codes, or upstream errors. */
export async function GET(req:Request){
 const config=requireMetaConfig(req.url);
 if(!config)return Response.json({error:'META_NOT_CONFIGURED'},{status:503,headers});
 const {data:{user},error:authError}=await getServerUser();
 if(authError||!user||await supportSession())return new Response(null,{status:401,headers});
 try{await requireOwner(user.id);}catch{return new Response(null,{status:403,headers});}
 const url=new URL(req.url);
 const state=url.searchParams.get('state');
 if(!validOAuthState(state))return redirect(url.origin,'invalid-state');
 const hash=metaStateHash(state);
 const admin=createAdminSupabase();
 // The conditional UPDATE consumes an OAuth challenge exactly once and binds it to its owner.
 const status=url.searchParams.get('error')?'declined':'exchanging';
 const {data:attempt,error:claimError}=await admin.from('nara_social_oauth_attempts')
  .update({status})
  .eq('actor_user_id',user.id).eq('provider','meta').eq('state_hash',hash)
  .eq('status','pending').gt('expires_at',new Date().toISOString())
  .select('id').maybeSingle();
 if(claimError||!attempt)return redirect(url.origin,'invalid-state');
 if(status==='declined')return redirect(url.origin,'cancelled');
 const code=url.searchParams.get('code');
 if(!validMetaAuthorizationCode(code)){
  await admin.from('nara_social_oauth_attempts').update({status:'failed'}).eq('id',attempt.id).eq('status','exchanging');
  return redirect(url.origin,'error');
 }
 try{
  const token=await fetchMetaUserToken(code,config);
  const sealed=sealMetaToken(token.access_token,user.id,config);
  const {error:saveError}=await admin.from('nara_social_connections').upsert({
    actor_user_id:user.id,provider:'meta',status:'pending_page_selection',
    token_expires_at:token.expires_at,
    scopes_requested:['pages_show_list','pages_read_engagement','pages_manage_posts','instagram_basic','instagram_content_publish','business_management'],
    ...sealed,
    updated_at:new Date().toISOString(),
  },{onConflict:'actor_user_id,provider'});
  if(saveError)throw Error('TOKEN_PERSISTENCE_FAILED');
  await admin.from('nara_social_oauth_attempts').update({status:'completed'}).eq('id',attempt.id).eq('status','exchanging');
  return redirect(url.origin,'authorized-review');
 }catch{
  await admin.from('nara_social_oauth_attempts').update({status:'failed'}).eq('id',attempt.id).eq('status','exchanging');
  // Never expose the provider's error, authorization code, or encrypted access token.
  return redirect(url.origin,'error');
 }
}

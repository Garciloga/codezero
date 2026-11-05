import {getServerUser} from '../../../../../../../lib/supabase-server';
import {requireOwner,createAdminSupabase} from '../../../../../../../lib/admin';
import {supportSession} from '../../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../../lib/security';
import {boundedJson} from '../../../../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../../../../lib/rate-limit';
import {getVerifiedMetaCatalog} from '../../../../../../../lib/nara-copilot/meta-pages-server';
import {sealMetaToken} from '../../../../../../../lib/nara-copilot/meta-oauth-server';
import {validateSelectedAssets} from '../../../../../../../lib/nara-copilot/meta-pages.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow'};
/** Explicit owner choice, verified again against the provider, never publishes. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return Response.json({error:'UNTRUSTED_ORIGIN'},{status:403,headers});
 const {data:{user},error:authError}=await getServerUser();
 if(authError||!user||await supportSession())return Response.json({error:'UNAUTHORIZED'},{status:401,headers});
 try{await requireOwner(user.id);}catch{return Response.json({error:'FORBIDDEN'},{status:403,headers});}
 try{const rate=await consumeRateLimit('nara-meta-select:'+user.id,8,3600);
  if(!rate.allowed)return Response.json({error:'RATE_LIMIT'},{status:429,headers});
 }catch{return Response.json({error:'RATE_LIMIT_UNAVAILABLE'},{status:503,headers});}
 let body:unknown;
 try{body=await boundedJson(req,1024);}catch{return Response.json({error:'INVALID_BODY'},{status:400,headers});}
 if(!body||typeof body!=='object'||Array.isArray(body))return Response.json({error:'INVALID_BODY'},{status:400,headers});
 const input=body as Record<string,unknown>;
 try{
  const {catalog,config}=await getVerifiedMetaCatalog(user.id,req.url);
  const choice=validateSelectedAssets(catalog,input.pageId,input.networks);
  if(!choice.ok)return Response.json({error:choice.reason},{status:400,headers});
  const page=choice.page;
  const encrypted=sealMetaToken(choice.token,user.id,config);
  const {data,error}=await createAdminSupabase().from('nara_social_connections')
   .update({
    selected_page_id:page.id,
    selected_page_name:page.name,
    selected_ig_id:choice.networks.includes('instagram')?page.instagramId:null,
    selected_networks:choice.networks,
    page_token_ciphertext:encrypted.token_ciphertext,
    page_token_iv:encrypted.token_iv,
    page_token_tag:encrypted.token_tag,
    permissions_verified_at:new Date().toISOString(),
    status:'pending_publish_review',
    updated_at:new Date().toISOString(),
   })
   .eq('actor_user_id',user.id).eq('provider','meta')
   .in('status',['pending_page_selection','pending_publish_review']).select('id').maybeSingle();
  if(error||!data)return Response.json({error:'SELECTION_NOT_SAVED'},{status:503,headers});
  return Response.json({saved:true,status:'pending_publish_review',page:{id:page.id,name:page.name},
    networks:choice.networks,canPublish:false},{headers});
 }catch{return Response.json({error:'PAGE_VERIFICATION_UNAVAILABLE'},{status:503,headers});}
}

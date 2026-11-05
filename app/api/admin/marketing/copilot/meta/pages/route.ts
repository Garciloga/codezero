import {getServerUser} from '../../../../../../../lib/supabase-server';
import {requireOwner} from '../../../../../../../lib/admin';
import {supportSession} from '../../../../../../../lib/support-session';
import {consumeRateLimit} from '../../../../../../../lib/rate-limit';
import {getVerifiedMetaCatalog} from '../../../../../../../lib/nara-copilot/meta-pages-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow'};
/** Owner-only discovery. Explicitly omit all access tokens and upstream payloads. */
export async function GET(req:Request){
 const {data:{user},error:authError}=await getServerUser();
 if(authError||!user||await supportSession())return Response.json({error:'UNAUTHORIZED'},{status:401,headers});
 try{await requireOwner(user.id);}catch{return Response.json({error:'FORBIDDEN'},{status:403,headers});}
 try{const rate=await consumeRateLimit('nara-meta-discovery:'+user.id,10,600);
  if(!rate.allowed)return Response.json({error:'RATE_LIMIT'},{status:429,headers});
  const {catalog}=await getVerifiedMetaCatalog(user.id,req.url);
  return Response.json({pages:catalog.pages,truncated:catalog.truncated,
    canPublish:false,connectionType:'owner_meta_review'}, {headers});
 }catch{return Response.json({error:'PAGE_VERIFICATION_UNAVAILABLE'},{status:503,headers});}
}

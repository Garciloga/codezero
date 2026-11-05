import {getServerUser} from '../../../../../../lib/supabase-server';
import {requireOwner} from '../../../../../../lib/admin';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {boundedJson} from '../../../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {assessDirectDraft} from '../../../../../../lib/nara-copilot/direct-publishing.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow'};

/** Owner-only dry-run. It deliberately NEVER publishes, schedules, queues or stores a post. */
export async function POST(req:Request){
  if(!isTrustedBrowserRequest(req))return Response.json({error:'UNTRUSTED_ORIGIN'},{status:403,headers});
  const {data:{user},error:authError}=await getServerUser();
  if(authError||!user||await supportSession())return Response.json({error:'UNAUTHORIZED'},{status:401,headers});
  try{await requireOwner(user.id);}catch{return Response.json({error:'FORBIDDEN'},{status:403,headers});}
  let limited;
  try{limited=await consumeRateLimit('nara-copilot-preflight:'+user.id,30,600);}
  catch{return Response.json({error:'RATE_LIMIT_UNAVAILABLE'},{status:503,headers});}
  if(!limited.allowed)return Response.json({error:'RATE_LIMIT'},{status:429,headers});
  let body:unknown;
  try{body=await boundedJson(req,6500);}catch{
    return Response.json({error:'INVALID_BODY'},{status:400,headers});
  }
  const result=assessDirectDraft(body);
  return Response.json(result,{status:200,headers});
}

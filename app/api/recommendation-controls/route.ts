import {workspaceUser} from '../../../lib/workspace-server';
import {trustedWorkspaceMutation} from '../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {boundedJson} from '../../../lib/bounded-json';
import {privateJson} from '../../../lib/detroid/http';
import {decodeControl,recommendationControlsEnabled,writeControl} from '../../../lib/learning-recommendation-controls';

export const dynamic='force-dynamic';
/** C1 · Own dismiss/snooze controls through the signed-in RLS client (never service_role). */
export async function POST(req:Request){
 if(!recommendationControlsEnabled())return privateJson({error:'NOT_FOUND'},404);
 if(!trustedWorkspaceMutation(req))return privateJson({error:'FORBIDDEN'},403);
 if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return privateJson({error:'INVALID_CONTENT_TYPE'},415);
 const session=await workspaceUser();if(!session)return privateJson({error:'UNAUTHENTICATED'},401);
 const rate=await consumeRateLimit('recommendation-controls:'+session.user.id,60,600);if(!rate.allowed)return privateJson({error:'RATE_LIMITED'},429);
 let body:unknown;try{body=await boundedJson(req,2000);}catch{return privateJson({error:'INVALID_BODY'},400);}
 const input=decodeControl(body);if(!input)return privateJson({error:'INVALID_REQUEST'},400);
 try{return privateJson(await writeControl(session.supabase,input));}
 catch(error){
  const code=error instanceof Error?error.message:'';
  return privateJson({error:code==='FORBIDDEN'||code==='REQUEST_CONFLICT'?code:'CONTROLS_UNAVAILABLE'},code==='FORBIDDEN'?403:code==='REQUEST_CONFLICT'?409:503);
 }
}

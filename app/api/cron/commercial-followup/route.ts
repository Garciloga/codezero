import {workerAuthorized} from '../../../../lib/worker-authorization';
import {observeOperation} from '../../../../lib/operation-observability';
import {runOrganicFollowups} from '../../../../lib/organic-followup-server';
import {followupReady} from '../../../../lib/organic-followup';

export const runtime='nodejs';
export const maxDuration=60;

/** Daily, server-only; a feature flag and a signed worker credential are both required.
 * No messages are directly sent here: we only enqueue deduplicated notification jobs. */
async function handle(req:Request){
 if(!workerAuthorized(req))return new Response(null,{status:401});
 if(!followupReady(process.env))return Response.json({state:'disabled'},{headers:{'Cache-Control':'no-store'}});
 try{
  const result=await runOrganicFollowups();
  return Response.json(result,{status:(result.state==='checked'||result.state==='preview')&&result.errors>0?503:200,headers:{'Cache-Control':'no-store'}});
 }catch{
  return Response.json({code:'COMMERCIAL_FOLLOWUP_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'no-store'}});
 }
}
export const GET=observeOperation('operations',handle);

import {workerAuthorized} from '../../../../lib/worker-authorization';
import {dispatchSlackAssignmentOutbox} from '../../../../lib/slack-outbox-server';
export const runtime='nodejs';
export const maxDuration=60;
export async function GET(req:Request){
 if(!workerAuthorized(req))return new Response(null,{status:401});
 try{
   const result=await dispatchSlackAssignmentOutbox();
   return Response.json(result,{headers:{'Cache-Control':'no-store'}});
 }catch{
   return Response.json({error:'SLACK_OUTBOX_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'no-store'}});
 }
}

export const maxDuration=300;
import {workerAuthorized} from '../../../../lib/worker-authorization';
import {observeOperation} from '../../../../lib/operation-observability';
import {runOps} from '../../../../lib/ops-server';
/** Shared job runner: Supabase scheduler every 5 min, Vercel daily cron as fallback. */
async function run(req:Request){
 if(!workerAuthorized(req))return new Response(null,{status:401});
 try{const r=await runOps();return Response.json(r,{status:r.jobs.some(j=>j.state==='dead'||j.state==='unknown'||j.state==='lease_lost')?503:200,headers:{'Cache-Control':'no-store'}});}
 catch{return Response.json({error:'OPS_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
export const GET=observeOperation('operations',run);

import {integrationRuntime,integrationsEnabled,workerAuthorized} from '../../../../lib/integration-server';

export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store'};
// Alertas: cola atrasada >10 min, leases vencidos o worker sin latido >15 min.
const MAX_DUE_SECONDS=600,MAX_SILENCE_SECONDS=900;

export async function GET(req:Request){
 if(!workerAuthorized(req.headers.get('authorization')))return Response.json({error:'UNAUTHORIZED'},{status:401,headers});
 if(!integrationsEnabled())return Response.json({ok:true,enabled:false},{headers});
 let stats:Record<string,unknown>;
 try{stats=await integrationRuntime().health();}catch{return Response.json({ok:false,database:false},{status:503,headers});}
 const lastTick=typeof stats.last_tick==='string'?Date.parse(stats.last_tick):NaN;
 const silence=Number.isFinite(lastTick)?Math.round((Date.now()-lastTick)/1000):null;
 const problems=[
  Number(stats.oldest_due_seconds)>MAX_DUE_SECONDS&&'QUEUE_BACKLOG',
  Number(stats.stuck)>0&&'STUCK_RUNS',
  (silence===null||silence>MAX_SILENCE_SECONDS)&&'WORKER_SILENT',
 ].filter(Boolean);
 return Response.json({ok:!problems.length,enabled:true,problems,worker_silence_seconds:silence,stats},{status:problems.length?503:200,headers});
}

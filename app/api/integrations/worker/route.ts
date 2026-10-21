import {integrationRuntime,integrationsEnabled,workerAuthorized} from '../../../../lib/integration-server';

export const dynamic='force-dynamic';
export const maxDuration=60;
const headers={'Cache-Control':'no-store'};

// Vercel Cron (GET, diario) y pg_cron (POST, cada minuto) con Authorization: Bearer <secreto>.
async function handle(req:Request){
 if(!workerAuthorized(req.headers.get('authorization')))return Response.json({error:'UNAUTHORIZED'},{status:401,headers});
 if(!integrationsEnabled())return Response.json({ok:true,skipped:'INTEGRATIONS_DISABLED'},{headers});
 const tick=await integrationRuntime().runScheduledTick({signal:AbortSignal.timeout(50000)});
 return Response.json({ok:!tick.error,tenants:tick.tenants,processed:tick.processed,failures:tick.failures,error:tick.error},{status:tick.error?503:200,headers});
}
export const GET=handle;
export const POST=handle;

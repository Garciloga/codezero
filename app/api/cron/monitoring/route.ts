import {timingSafeEqual} from 'node:crypto';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationAlerts} from '../../../../lib/operation-events.mjs';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 const secret=process.env.CRON_SECRET,given=Buffer.from(req.headers.get('authorization')??'');
 if(!secret||secret.length<16)return new Response(null,{status:401});
 const expected=Buffer.from('Bearer '+secret);
 if(given.length!==expected.length||!timingSafeEqual(given,expected))return new Response(null,{status:401});
 const admin=createAdminSupabase();
 const imported=await admin.rpc('import_auth_operation_events',{p_environment:process.env.VERCEL_ENV??'production'});
 if(imported.error)return Response.json({error:'AUTH_AUDIT_IMPORT_UNAVAILABLE'},{status:503});
 const {data,error}=await admin.rpc('operation_monitor_snapshot');
 if(error)return Response.json({error:'MONITOR_UNAVAILABLE'},{status:503});
 const alerts=operationAlerts(data??[]);for(const alert of alerts)console.warn(JSON.stringify({type:'operation_alert',...alert}));
 const {error:purgeError}=await admin.rpc('purge_operation_events');
 return Response.json({alerts:alerts.length,cleanup:purgeError?'failed':'ok'},{status:purgeError?503:200,headers:{'Cache-Control':'no-store'}});
}

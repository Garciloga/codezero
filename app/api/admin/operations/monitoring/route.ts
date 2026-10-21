import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {operationAlerts} from '../../../../../lib/operation-events.mjs';
export const dynamic='force-dynamic';
export async function GET(){
 if(!await operationsStaff())return new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
 const {data,error}=await createAdminSupabase().rpc('operation_monitor_snapshot');
 if(error)return Response.json({error:'MONITOR_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'private, no-store'}});
 return Response.json({windowMinutes:15,signals:data,alerts:operationAlerts(data??[])},{headers:{'Cache-Control':'private, no-store'}});
}

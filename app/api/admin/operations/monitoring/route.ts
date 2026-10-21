import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {operationAlerts} from '../../../../../lib/operation-events.mjs';
export const dynamic='force-dynamic';
export async function GET(){
 if(!await operationsStaff())return new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
 const {data,error}=await createAdminSupabase().rpc('operation_monitor_snapshot');
 if(error)return Response.json({error:'MONITOR_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'private, no-store'}});
 const scheduler=await createAdminSupabase().rpc('support_block_scheduler_state');
 return Response.json({scheduler:scheduler.error?null:scheduler.data,windowMinutes:15,signals:data,alerts:operationAlerts(data??[]),capabilities:{invitationDelivery:process.env.CODEZERO_INVITATION_EMAIL==='1'&&!!process.env.RESEND_API_KEY&&!!process.env.CODEZERO_INVITATION_FROM,financialExecution:process.env.GARCILOGA_SEAT_RENEWALS_ENABLED==='1',stripeMode:process.env.STRIPE_SECRET_KEY?.startsWith('sk_test_')?'test':process.env.STRIPE_SECRET_KEY?'live':'unconfigured'}},{headers:{'Cache-Control':'private, no-store'}});
}

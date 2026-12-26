import {workerAuthorized} from '../../../../lib/worker-authorization';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {dispatchDueTrainingCampaigns} from '../../../../lib/growth-suite/campaign-dispatch';
import {dispatchDevelopmentSessionReminders} from '../../../../lib/growth-suite/session-reminders';
import {dispatchNotificationEmailBatch} from '../../../../lib/notification-email-server';
import {notificationEmailEnabled} from '../../../../lib/notification-email-policy.mjs';
export const maxDuration=120;
export async function GET(req:Request){
 if(!growthAdvancedEnabled())return new Response(null,{status:404});
 if(!workerAuthorized(req))return new Response(null,{status:401});
 try{
  const sessions=await dispatchDevelopmentSessionReminders();
  const campaigns=await dispatchDueTrainingCampaigns();
  // Dedicated, additional approval gate: the existing outbox processes opt-in
  // email jobs with suppressions, quotas and provider idempotency. Never on by default.
  const email=process.env.CODEZERO_GROWTH_CAMPAIGN_EMAIL_DISPATCH==='1'&&notificationEmailEnabled()
   ?await dispatchNotificationEmailBatch():null;
  return Response.json({sessions,campaigns,email},{headers:{'Cache-Control':'no-store'}});
 }
 catch{return Response.json({error:'CAMPAIGN_DISPATCH_FAILED'},{status:503});}
}

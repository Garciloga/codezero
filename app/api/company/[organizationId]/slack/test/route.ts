import {companySlackAdmin,slackSettingsUrl} from '../../../../../../lib/slack-tenant-server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {trustedWorkspaceMutation} from '../../../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {postSlackConnectionTest} from '../../../../../../lib/slack-notification-server';
export const runtime='nodejs';
type Context={params:Promise<{organizationId:string}>};
export async function POST(req:Request,{params}:Context) {
  if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
  const {organizationId:org}=await params,session=await companySlackAdmin(org);
  if(!session)return new Response(null,{status:403});
  if(process.env.GARCILOGA_SLACK_TEST_SEND_ENABLED!=='1')return new Response(null,{status:503});
  if(!(await consumeRateLimit('slack-test:'+org,3,600)).allowed)return new Response(null,{status:429});
  const admin=createAdminSupabase();
  const {data,error}=await admin.from('organization_slack_connections')
    .select('notification_channel_id').eq('organization_id',org).is('disconnected_at',null).maybeSingle();
  if(error)return new Response(null,{status:503});
  if(!data?.notification_channel_id)return new Response(null,{status:409});
  try{await postSlackConnectionTest(org,data.notification_channel_id);}
  catch{return Response.redirect(slackSettingsUrl(org,'test_failed'),303);}
  await admin.from('organization_slack_connections').update({last_test_at:new Date().toISOString()})
    .eq('organization_id',org).eq('notification_channel_id',data.notification_channel_id).is('disconnected_at',null);
  return Response.redirect(slackSettingsUrl(org,'test_sent'),303);
}

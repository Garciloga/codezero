import {createAdminSupabase} from '../../../../../../lib/admin';
import {companySlackAdmin} from '../../../../../../lib/slack-tenant-server';
import {trustedWorkspaceMutation} from '../../../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {slackSettingsUrl} from '../../../../../../lib/slack-tenant-server';

export const runtime = 'nodejs';
type Context={params:Promise<{organizationId:string}>};
export async function POST(req:Request,{params}:Context) {
  if (!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL)) return new Response(null,{status:403});
  const {organizationId:org}=await params;
  const context=await companySlackAdmin(org);
  if (!context) return new Response(null,{status:403});
  if (!(await consumeRateLimit('slack-disconnect:'+org+':'+context.user.id,5,600)).allowed)
    return new Response(null,{status:429});
  const admin=createAdminSupabase();
  const {data,error}=await admin.from('organization_slack_connections').update({
    disconnected_at:new Date().toISOString(),
    updated_at:new Date().toISOString(),
    access_token_ciphertext:null,refresh_token_ciphertext:null,access_token_expires_at:null,
    notification_channel_id:null,notification_channel_name:null,
    notification_categories:[],notifications_enabled:false
  }).eq('organization_id',org).is('disconnected_at',null).select('slack_team_id').maybeSingle();
  if (error) return new Response(null,{status:503});
  if (data) await admin.from('organization_audit_log').insert({
    organization_id:org,actor_id:context.user.id,action:'slack_disconnected',
    metadata:{slack_team_id:data.slack_team_id}
  });
  return Response.redirect(slackSettingsUrl(org,data?'disconnected':'unavailable'),303);
}

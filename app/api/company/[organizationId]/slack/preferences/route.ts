import {companySlackAdmin,slackSettingsUrl} from '../../../../../../lib/slack-tenant-server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {trustedWorkspaceMutation} from '../../../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {allowedSlackCategories} from '../../../../../../lib/slack-signature.mjs';
import {resolveSlackPublicChannel} from '../../../../../../lib/slack-notification-server';

export const runtime='nodejs';
type Context={params:Promise<{organizationId:string}>};
export async function POST(req:Request,{params}:Context) {
  if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
  const {organizationId:org}=await params,session=await companySlackAdmin(org);
  if(!session)return new Response(null,{status:403});
  if(!(await consumeRateLimit('slack-preferences:'+org+':'+session.user.id,10,600)).allowed)
    return new Response(null,{status:429});
  let form:FormData;
  try{form=await boundedForm(req,12000);}catch{return new Response(null,{status:400});}
  const channelId=String(form.get('channel_id')??'').trim();
  const categories=form.getAll('category').map(v=>String(v));
  if(!allowedSlackCategories(categories))return new Response(null,{status:400});
  const enabled=form.get('enabled')==='1';
  if(enabled && (!channelId || categories.length===0))return new Response(null,{status:400});
  let channel:{id:string;name:string}|null=null;
  if(channelId) {
    try{channel=await resolveSlackPublicChannel(org,channelId);}
    catch{return Response.redirect(slackSettingsUrl(org,'channel_invalid'),303);}
  }
  const {error}=await createAdminSupabase().from('organization_slack_connections')
    .update({notification_channel_id:channel?.id??null,
      notification_channel_name:channel?.name??null,
      notification_categories:categories,notifications_enabled:enabled,
      updated_at:new Date().toISOString()})
    .eq('organization_id',org).is('disconnected_at',null)
    .select('organization_id').single();
  if(error)return Response.json({error:'SLACK_PREFERENCES_FAILED'},{status:503});
  return Response.redirect(slackSettingsUrl(org,'configured'),303);
}

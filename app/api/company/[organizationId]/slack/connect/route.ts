import {randomBytes} from 'node:crypto';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {companySlackAdmin,hashSlackState,slackEnabled,slackInstallUrl} from '../../../../../../lib/slack-tenant-server';
import {trustedWorkspaceMutation} from '../../../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';

export const runtime = 'nodejs';
type Context = {params:Promise<{organizationId:string}>};
export async function POST(req:Request,{params}:Context) {
  if (!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL)) return new Response(null,{status:403});
  const {organizationId:org}=await params;
  const context=await companySlackAdmin(org);
  if (!context) return new Response(null,{status:403});
  if (!slackEnabled()) return Response.json({error:'SLACK_NOT_ENABLED'},{status:503});
  const rate=await consumeRateLimit('slack-connect:'+org+':'+context.user.id,5,600);
  if (!rate.allowed) return new Response(null,{status:429});
  try {
    const state=randomBytes(32).toString('base64url');
    const {error}=await createAdminSupabase().from('organization_slack_oauth_states').insert({
      state_hash:hashSlackState(state), organization_id:org, actor_id:context.user.id,
      expires_at:new Date(Date.now()+10*60*1000).toISOString()
    });
    if (error) return Response.json({error:'SLACK_STATE_UNAVAILABLE'},{status:503});
    return Response.redirect(slackInstallUrl(state),303);
  } catch {
    return Response.json({error:'SLACK_CONFIGURATION_ERROR'},{status:503});
  }
}

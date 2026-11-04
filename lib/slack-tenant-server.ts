import 'server-only';
import {encryptSlackSecret,decryptSlackSecret,hashSlackState} from './slack-crypto.mjs';
import {createAdminSupabase} from './admin';
import {companyContext} from './company-server';

const SCOPES = 'chat:write,channels:read,commands';
export function slackEnabled() {
  return process.env.GARCILOGA_SLACK_INSTALLATIONS_ENABLED === '1'
    && Boolean(process.env.SLACK_CLIENT_ID && process.env.SLACK_CLIENT_SECRET
      && process.env.SLACK_REDIRECT_URI && /^[a-fA-F0-9]{64}$/.test(process.env.SLACK_ENCRYPTION_KEY ?? ''));
}
export {encryptSlackSecret,decryptSlackSecret,hashSlackState} from './slack-crypto.mjs';
export function slackCallbackUrl(): string {
  const uri = new URL(process.env.SLACK_REDIRECT_URI ?? '');
  if (uri.protocol !== 'https:' && !(process.env.NODE_ENV !== 'production' && uri.hostname === 'localhost')) {
    throw Error('INVALID_SLACK_REDIRECT_URI');
  }
  if (uri.pathname !== '/api/integrations/slack/callback' || uri.search || uri.hash) throw Error('INVALID_SLACK_REDIRECT_URI');
  return uri.toString();
}
export function slackSettingsUrl(organizationId: string, result: string) {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (!configured) throw Error('APP_URL_REQUIRED');
  const url = new URL('/teams/' + organizationId + '/settings', configured);
  url.searchParams.set('slack', result);
  return url.toString();
}
export function slackInstallUrl(state: string) {
  const url = new URL('https://slack.com/oauth/v2/authorize');
  url.searchParams.set('client_id', process.env.SLACK_CLIENT_ID ?? '');
  url.searchParams.set('scope', SCOPES);
  url.searchParams.set('redirect_uri', slackCallbackUrl());
  url.searchParams.set('state', state);
  return url.toString();
}
export async function companySlackAdmin(org: string) {
  const context = await companyContext(org);
  return context?.manager && context.profile.status === 'active' ? context : null;
}
export async function claimSlackState(state: string, actorId: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(state)) return null;
  const admin = createAdminSupabase();
  const {data, error} = await admin.from('organization_slack_oauth_states')
    .update({consumed_at: new Date().toISOString()})
    .eq('state_hash', hashSlackState(state))
    .eq('actor_id', actorId).is('consumed_at', null)
    .gt('expires_at', new Date().toISOString())
    .select('organization_id').maybeSingle();
  if (error) throw Error('SLACK_STATE_UNAVAILABLE');
  return data?.organization_id ?? null;
}
type SlackExchange = {
  ok?: boolean; error?: string; access_token?: string; scope?: string; token_type?: string;
  refresh_token?: string; expires_in?: number;
  team?: {id?: string; name?: string};
  enterprise?: {id?: string}; bot_user_id?: string;
  is_enterprise_install?: boolean;
};
export async function exchangeSlackCode(code: string): Promise<SlackExchange> {
  const form = new URLSearchParams({
    code, client_id:process.env.SLACK_CLIENT_ID ?? '',
    client_secret:process.env.SLACK_CLIENT_SECRET ?? '',
    redirect_uri:slackCallbackUrl()
  });
  const response = await fetch('https://slack.com/api/oauth.v2.access', {
    method:'POST', body:form, cache:'no-store',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw Error('SLACK_EXCHANGE_UNAVAILABLE');
  return await response.json() as SlackExchange;
}
export async function saveSlackInstall(org:string, actor:string, installation:SlackExchange) {
  if (!installation.ok || installation.is_enterprise_install ||
      !installation.access_token || installation.token_type !== 'bot' ||
      !['chat:write','channels:read','commands'].every(s=>installation.scope?.split(',').includes(s)) ||
      !installation.team?.id || !/^[A-Z0-9]{5,32}$/.test(installation.team.id)) {
    return 'denied';
  }
  const teamName = (installation.team.name || 'Slack workspace').slice(0,160);
  const admin = createAdminSupabase();
  const {data: existing, error: lookupError} = await admin.from('organization_slack_connections')
    .select('organization_id').eq('slack_team_id', installation.team.id)
    .is('disconnected_at', null).maybeSingle();
  if (lookupError) return 'failed';
  if (existing && existing.organization_id !== org) return 'conflict';
  const expires = installation.expires_in && Number.isFinite(installation.expires_in) && installation.expires_in > 0
    ? new Date(Date.now()+installation.expires_in*1000).toISOString() : null;
  const {error} = await admin.from('organization_slack_connections').upsert({
    organization_id:org, slack_team_id:installation.team.id, slack_team_name:teamName,
    slack_enterprise_id:installation.enterprise?.id ?? null,
    bot_user_id:installation.bot_user_id ?? null, granted_scopes:installation.scope,
    access_token_ciphertext:encryptSlackSecret(installation.access_token),
    refresh_token_ciphertext:installation.refresh_token ? encryptSlackSecret(installation.refresh_token) : null,
    access_token_expires_at:expires,
    connected_by:actor, connected_at:new Date().toISOString(), disconnected_at:null,
    updated_at:new Date().toISOString(),
    notification_channel_id:null, notification_channel_name:null,
    notification_categories:[], notifications_enabled:false, last_test_at:null
  }, {onConflict:'organization_id'});
  if (error) return error.code === '23505' ? 'conflict' : 'failed';
  await admin.from('organization_audit_log').insert({
    organization_id:org, actor_id:actor, action:'slack_connected',
    metadata:{slack_team_id:installation.team.id}
  });
  return 'connected';
}

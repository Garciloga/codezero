import 'server-only';
import {createAdminSupabase} from './admin';
import {decryptSlackSecret,encryptSlackSecret} from './slack-tenant-server';
import {validSlackChannelId} from './slack-signature.mjs';

type SlackConnection={
  organization_id:string; slack_team_id:string;
  access_token_ciphertext:string|null; refresh_token_ciphertext:string|null;
  access_token_expires_at:string|null; disconnected_at:string|null;
};
type SlackResponse={
  ok?:boolean; error?:string; access_token?:string; refresh_token?:string;
  expires_in?:number; token_type?:string; team?:{id?:string};
  channel?:string|{id?:string;name?:string;is_member?:boolean;is_private?:boolean;
    is_archived?:boolean;is_ext_shared?:boolean;is_org_shared?:boolean};
  team_id?:string; ts?:string;
};
async function getConnection(org:string):Promise<SlackConnection> {
  const db=createAdminSupabase();
  const {data,error}=await db.from('organization_slack_connections')
    .select('organization_id,slack_team_id,access_token_ciphertext,refresh_token_ciphertext,access_token_expires_at,disconnected_at')
    .eq('organization_id',org).is('disconnected_at',null).maybeSingle();
  if(error)throw Error('SLACK_STORAGE_UNAVAILABLE');
  if(!data?.access_token_ciphertext)throw Error('SLACK_NOT_CONNECTED');
  return data as SlackConnection;
}
export async function slackBotAuth(org:string):Promise<{token:string;team:string}> {
  // Only server routes may call this, after validating the active company administrator.
  let row=await getConnection(org);
  if(row.access_token_expires_at && Date.parse(row.access_token_expires_at)<=Date.now()+5*60*1000){
    if(!row.refresh_token_ciphertext)throw Error('SLACK_TOKEN_EXPIRED');
    const previousCiphertext=row.refresh_token_ciphertext;
    const response=await fetch('https://slack.com/api/oauth.v2.access',{
      method:'POST',cache:'no-store',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({
        grant_type:'refresh_token',
        client_id:process.env.SLACK_CLIENT_ID ?? '',
        client_secret:process.env.SLACK_CLIENT_SECRET ?? '',
        refresh_token:decryptSlackSecret(previousCiphertext)
      }),
      signal:AbortSignal.timeout(10000)
    });
    if(!response.ok)throw Error('SLACK_REFRESH_UNAVAILABLE');
    const next=await response.json() as SlackResponse;
    if(!next.ok || !next.access_token || !next.refresh_token ||
      next.token_type!=='bot' || !next.expires_in ||
      (next.team?.id && next.team.id!==row.slack_team_id))throw Error('SLACK_REFRESH_FAILED');
    const expires=new Date(Date.now()+next.expires_in*1000).toISOString();
    const db=createAdminSupabase();
    // Compare-and-swap prevents stale concurrent requests or disconnects
    // from reintroducing already-invalidated credentials.
    const {data,error}=await db.from('organization_slack_connections')
      .update({access_token_ciphertext:encryptSlackSecret(next.access_token),
        refresh_token_ciphertext:encryptSlackSecret(next.refresh_token),
        access_token_expires_at:expires,updated_at:new Date().toISOString()})
      .eq('organization_id',org).is('disconnected_at',null)
      .eq('refresh_token_ciphertext',previousCiphertext).select('organization_id').maybeSingle();
    if(error)throw Error('SLACK_REFRESH_STORAGE_FAILED');
    if(data) return {token:next.access_token,team:row.slack_team_id};
    row=await getConnection(org);
    if(row.access_token_expires_at && Date.parse(row.access_token_expires_at)<=Date.now()+30*1000)
      throw Error('SLACK_REFRESH_RACE');
  }
  return {token:decryptSlackSecret(row.access_token_ciphertext!),team:row.slack_team_id};
}
async function slackApi<T extends SlackResponse>(token:string,method:string,params:Record<string,unknown>) {
  // Caller supplies only hardcoded Slack API methods, not user-controlled URLs.
  const response=await fetch('https://slack.com/api/'+method,{
    method:'POST',cache:'no-store',headers:{
      Authorization:'Bearer '+token,'Content-Type':'application/json; charset=utf-8'
    },body:JSON.stringify(params),signal:AbortSignal.timeout(10000)
  });
  if(response.status===429){
    const retryAfter=response.headers.get('retry-after') ?? '30';
    const retry=Number(retryAfter);
    throw Error('SLACK_RATE_LIMITED:'+Math.min(3600,Math.max(10,Number.isFinite(retry)?Math.trunc(retry):30)));
  }
  if(!response.ok)throw Error('SLACK_API_UNAVAILABLE');
  const result=await response.json() as T;
  if(!result.ok)throw Error('SLACK_API_'+(result.error ?? 'FAILED').replace(/[^A-Z0-9_]/gi,'').slice(0,60));
  return result;
}
export async function resolveSlackPublicChannel(org:string,channelId:string) {
  if(!validSlackChannelId(channelId) || !channelId.startsWith('C')) throw Error('INVALID_SLACK_CHANNEL');
  const {token}=await slackBotAuth(org);
  const result=await slackApi(token,'conversations.info',{channel:channelId});
  const channel=result.channel;
  if(!channel || typeof channel !== 'object' || channel.id!==channelId || channel.is_private!==false ||
    channel.is_archived!==false || channel.is_ext_shared===true || channel.is_org_shared===true ||
    channel.is_member!==true || !channel.name ||
    channel.name.length>80) throw Error('SLACK_CHANNEL_NOT_AVAILABLE');
  return {id:channelId,name:channel.name};
}
export async function postSlackConnectionTest(org:string,channelId:string) {
  const channel=await resolveSlackPublicChannel(org,channelId);
  const {token,team}=await slackBotAuth(org);
  // Verify workspace identity using the installation token before posting.
  const auth=await slackApi(token,'auth.test',{});
  if(auth.team_id!==team)throw Error('SLACK_WORKSPACE_MISMATCH');
  const reply=await slackApi(token,'chat.postMessage',{
    channel:channel.id,
    text:'✅ Prueba de conexión de Garciloga. Esta es una notificación de diagnóstico solicitada por el administrador. No contiene datos de empleados.',
    unfurl_links:false,unfurl_media:false,link_names:false
  });
  if(!reply.ts || typeof reply.channel !== 'string' || reply.channel!==channel.id)
    throw Error('SLACK_SEND_UNCONFIRMED');
  return {channel:channel.name};
}


/** Generic notices, no names or individual training outcomes. */
export async function postSlackAssignmentNotice(org:string,channelId:string,jobId:string) {
  const {slackAssignmentMessage} = await import('./slack-delivery-policy.mjs');
  const channel=await resolveSlackPublicChannel(org,channelId);
  const {token,team}=await slackBotAuth(org);
  const auth=await slackApi(token,'auth.test',{});
  if(auth.team_id!==team)throw Error('SLACK_WORKSPACE_MISMATCH');
  const response=await slackApi(token,'chat.postMessage',{
    channel:channel.id,client_msg_id:jobId,
    text:slackAssignmentMessage(org,process.env.NEXT_PUBLIC_APP_URL??''),
    unfurl_links:false,unfurl_media:false,link_names:false,parse:'none'
  });
  if(!response.ts || typeof response.channel!=='string' || response.channel!==channel.id)
    throw Error('SLACK_SEND_UNCONFIRMED');
  return response.ts;
}

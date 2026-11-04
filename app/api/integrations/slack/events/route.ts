import {createAdminSupabase} from '../../../../../lib/admin';
import {verifySlackRequest} from '../../../../../lib/slack-signature.mjs';

export const runtime = 'nodejs';
export async function POST(req:Request) {
  const secret=process.env.SLACK_SIGNING_SECRET ?? '';
  if (process.env.GARCILOGA_SLACK_EVENTS_ENABLED!=='1' || !secret || !/^A[A-Z0-9]{4,31}$/.test(process.env.SLACK_APP_ID ?? ''))
    return new Response(null,{status:503});
  const size=Number(req.headers.get('content-length') ?? '0');
  if(size>65536)return new Response(null,{status:413});
  let raw:string;
  try {
    raw=await req.text();
    if(Buffer.byteLength(raw,'utf8')>65536)return new Response(null,{status:413});
  } catch{return new Response(null,{status:400});}
  if(!verifySlackRequest({body:raw,timestamp:req.headers.get('x-slack-request-timestamp'),
    signature:req.headers.get('x-slack-signature'),secret}))return new Response(null,{status:401});
  let body:Record<string,unknown>;
  try{body=JSON.parse(raw) as Record<string,unknown>;}
  catch{return new Response(null,{status:400});}
  if(body.api_app_id!==process.env.SLACK_APP_ID)
    return new Response(null,{status:403});
  if(body.type==='url_verification'){
    if(typeof body.challenge!=='string'||body.challenge.length>512)return new Response(null,{status:400});
    return Response.json({challenge:body.challenge});
  }
  if(body.type!=='event_callback')return Response.json({ok:true});
  const event=body.event as Record<string,unknown>|undefined;
  if(event?.type!=='app_uninstalled')return Response.json({ok:true});
  const team=body.team_id;
  if(typeof team!=='string'|| !/^[A-Z0-9]{5,32}$/.test(team))return new Response(null,{status:400});
  const eventTime=body.event_time;
  if(typeof eventTime!=='number'||!Number.isSafeInteger(eventTime) || eventTime<=0)
    return new Response(null,{status:400});
  // Old uninstall retries may arrive after a new installation. Do not revoke
  // credentials issued after the event occurred.
  const cutoff=new Date((eventTime+1)*1000).toISOString();
  const admin=createAdminSupabase();
  const now=new Date().toISOString();
  const {error}=await admin.from('organization_slack_connections')
    .update({disconnected_at:now,updated_at:now,access_token_ciphertext:null,
      refresh_token_ciphertext:null,access_token_expires_at:null,
      notification_channel_id:null,notification_channel_name:null,notifications_enabled:false})
    .eq('slack_team_id',team).is('disconnected_at',null).lt('connected_at',cutoff);
  if(error)return new Response(null,{status:503});
  return Response.json({ok:true});
}

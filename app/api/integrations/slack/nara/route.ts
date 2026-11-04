import {createAdminSupabase} from '../../../../../lib/admin';
import {verifySlackRequest} from '../../../../../lib/slack-signature.mjs';
import {naraGuidance} from '../../../../../lib/slack-nara-guidance.mjs';

export const runtime='nodejs';
export async function POST(req:Request) {
 if(process.env.GARCILOGA_SLACK_NARA_GUIDANCE_ENABLED!=='1')return new Response(null,{status:503});
 const signing=process.env.SLACK_SIGNING_SECRET??'';
 const appId=process.env.SLACK_APP_ID??'';
 if(signing.length<16||!/^A[A-Z0-9]{4,31}$/.test(appId))return new Response(null,{status:503});
 if(Number(req.headers.get('content-length')??'0')>8192)return new Response(null,{status:413});
 let raw:string;
 try{raw=await req.text();if(Buffer.byteLength(raw,'utf8')>8192)return new Response(null,{status:413});}
 catch{return new Response(null,{status:400});}
 if(!verifySlackRequest({body:raw,signature:req.headers.get('x-slack-signature'),
     timestamp:req.headers.get('x-slack-request-timestamp'),secret:signing}))
   return new Response(null,{status:401});
 const form=new URLSearchParams(raw);
 if(form.get('api_app_id')!==appId || form.get('command')!=='/nara')return new Response(null,{status:403});
 const team=form.get('team_id');
 if(!team|| !/^T[A-Z0-9]{4,31}$/.test(team))return new Response(null,{status:400});
 const {data,error}=await createAdminSupabase().from('organization_slack_connections')
  .select('organization_id').eq('slack_team_id',team)
  .is('disconnected_at',null).not('access_token_ciphertext','is',null).maybeSingle();
 if(error)return new Response(null,{status:503});
 if(!data)return Response.json({response_type:'ephemeral',
  text:'La conexión de Garciloga no está disponible en este Slack. Solicita a tu administrador que la configure.'});
 try{return Response.json({response_type:'ephemeral',
  text:naraGuidance(form.get('text'),data.organization_id,process.env.NEXT_PUBLIC_APP_URL??'')});}
 catch{return new Response(null,{status:503});}
}

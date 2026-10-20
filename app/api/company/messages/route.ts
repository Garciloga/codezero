import {randomUUID} from 'node:crypto';
import {queueNotificationEmail} from '../../../../lib/notification-email-server';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('company-message:'+session.user.id,30,60);if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,16000);}catch{return new Response(null,{status:413});}
 const org=String(form.get('organization_id')),team=String(form.get('team_id')??'')||null,action=String(form.get('action')??'send');
 if(!isUuid(org)||team&&!isUuid(team))return new Response(null,{status:400});
 const admin=createAdminSupabase();let result;
 if(action==='remove'){const id=form.get('message_id');if(!isUuid(id))return new Response(null,{status:400});result=await admin.rpc('remove_company_message',{p_org:org,p_actor:session.user.id,p_id:id});}
 else if(action==='send'){const request=form.get('request_id');if(!isUuid(request))return new Response(null,{status:400});result=await admin.rpc('send_company_message',{p_org:org,p_actor:session.user.id,p_team:team,p_request:request,p_body:String(form.get('body')??'')});}
 else return new Response(null,{status:400});
 // Best-effort announcement emails after authorized RPC, never message bodies or guessed recipients.
 if(action==='send'&&!result.error&&isUuid(result.data)){
  try{
   const selector=team?'organization_team_members':'organization_memberships';
   const audienceQuery=admin.from(selector).select('user_id').eq('organization_id',org);
   const audience=await (team?audienceQuery.eq('team_id',team).limit(51):audienceQuery.eq('active',true).limit(51));
   // Fail closed for large groups; never send to a random partial subset.
   if(!audience.error&&audience.data&&audience.data.length<=50){
    let users=audience.data.map(m=>m.user_id).filter((id:string)=>id!==session.user.id);
    if(team&&users.length){
     const verified=await admin.from('organization_memberships').select('user_id')
      .eq('organization_id',org).eq('active',true).in('user_id',users).limit(51);
     users=verified.error?[]:(verified.data??[]).map(m=>m.user_id);
    }
    await Promise.allSettled(users.map((id:string)=>queueNotificationEmail(id,'message','message:'+result.data,{organizationId:org})));
   }
  }catch{/* message is already saved, optional notices cannot change its outcome */}
 }

 return Response.redirect(new URL(`/teams/${org}/messages?result=${result.error?'failed':'saved'}${team?'&team='+team:''}`,process.env.NEXT_PUBLIC_APP_URL??req.url),303);
}

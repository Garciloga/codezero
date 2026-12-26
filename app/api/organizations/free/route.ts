import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';

const ERRORS=['INVALID_NAME','EMAIL_UNVERIFIED','ONE_FREE_ORGANIZATION','INVALID_EMAIL',
 'ALREADY_MEMBER','FREE_SEAT_LIMIT','UPGRADE_PENDING','FORBIDDEN','INVITATION_UNAVAILABLE','UNKNOWN_EMPLOYEE'] as const;
function resultCode(error:string|undefined) {
 return ERRORS.find(code=>error?.includes(code))??'FAILED';
}
function redirectBack(req:Request,path:string,code:string){
 const url=new URL(path,req.url);
 url.searchParams.set('result',code);
 return NextResponse.redirect(url,303);
}
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();
 if(!session)return new Response(null,{status:401});
 const limit=await consumeRateLimit('free-org:'+session.user.id,25,600);
 if(!limit.allowed)return redirectBack(req,'/organizations/free','RATE_LIMITED');
 let form:FormData;
 try{form=await boundedForm(req,3000);}catch{return new Response(null,{status:400});}
 const action=String(form.get('action')??'');
 const org=String(form.get('organization_id')??'');
 if(action!=='create'&&!isUuid(org))return new Response(null,{status:400});
 const admin=createAdminSupabase();
 try{
  if(action==='create'){
   const name=String(form.get('name')??'').trim();
   if(name.length<2||name.length>120)return redirectBack(req,'/organizations/free','INVALID_NAME');
   const result=await admin.rpc('free_org_create',{p_actor:session.user.id,p_name:name});
   if(result.error)return redirectBack(req,'/organizations/free',resultCode(result.error.message));
   if(!isUuid(result.data))return redirectBack(req,'/organizations/free','FAILED');
   return redirectBack(req,'/organizations/free/'+result.data,'CREATED');
  }
  if(action==='invite'){
   const email=String(form.get('email')??'').trim().toLowerCase();
   if(email.length>200)return redirectBack(req,'/organizations/free/'+org,'INVALID_EMAIL');
   const result=await admin.rpc('free_org_invite',{p_actor:session.user.id,p_org:org,p_email:email});
   return redirectBack(req,'/organizations/free/'+org,result.error?resultCode(result.error.message):'INVITED');
  }
  if(action==='revoke'||action==='remove'||action==='rename'){
   const params=action==='revoke'
    ?{p_actor:session.user.id,p_org:org,p_invite:String(form.get('invitation_id')??'')}
    :action==='remove'
    ?{p_actor:session.user.id,p_org:org,p_target:String(form.get('user_id')??'')}
    :{p_actor:session.user.id,p_org:org,p_name:String(form.get('name')??'').trim()};
   if(action==='revoke'&&!isUuid(String(form.get('invitation_id')??'')))return new Response(null,{status:400});
   if(action==='remove'&&!isUuid(String(form.get('user_id')??'')))return new Response(null,{status:400});
   const rpc=action==='revoke'?'free_org_revoke':action==='remove'?'free_org_remove':'free_org_rename';
   const result=await admin.rpc(rpc,params);
   return redirectBack(req,'/organizations/free/'+org,result.error?resultCode(result.error.message):'SAVED');
  }
  return new Response(null,{status:400});
 }catch{
  return redirectBack(req,action==='create'?'/organizations/free':'/organizations/free/'+org,'FAILED');
 }
}

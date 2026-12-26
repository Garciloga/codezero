import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedForm} from '../../../../lib/bounded-form';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {operationsStaff} from '../../../../lib/operations-server';
const ERRORS=['BETA_FULL','UNKNOWN_LEARNER'];
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();if(!staff)return new Response(null,{status:404});
 const rate=await consumeRateLimit('admin-beta:'+staff.user.id,60,3600);if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,4000);}catch{return new Response(null,{status:413});}
 const action=String(form.get('action')??''),admin=createAdminSupabase();
 let result;
 if(action==='invite'){
  const email=String(form.get('email')??'').trim().toLowerCase();if(!email||email.length>200)return new Response(null,{status:400});
  result=await admin.rpc('beta_invite',{p_actor:staff.user.id,p_email:email});
 }else if(action==='completed'||action==='withdrawn'){
  const user=String(form.get('user_id')??'');if(!isUuid(user))return new Response(null,{status:400});
  result=await admin.rpc('beta_set_status',{p_actor:staff.user.id,p_user:user,p_status:action});
 }else return new Response(null,{status:400});
 const code=result.error?ERRORS.find(e=>result.error?.message?.includes(e))??'failed':'saved';
 return NextResponse.redirect(new URL('/admin/beta?result='+code,req.url),303);
}

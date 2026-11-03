import {NextResponse} from 'next/server';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {requireAdmin} from '../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedForm} from '../../../../lib/bounded-form';
import {supportSession} from '../../../../lib/support-session';
import {announcementPayload,announcementErrorCode,isUuid,STATUS_TRANSITIONS} from '../../../../lib/announcements-policy.mjs';
// Toda escritura pasa por RPC security definer con auth.uid(): el servidor valida aquí y la base valida de nuevo.
const back=(req:Request,params:Record<string,string>)=>NextResponse.redirect(new URL('/admin/communications?'+new URLSearchParams(params),req.url),303);
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req)||await supportSession())return new Response(null,{status:403});
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.redirect(new URL('/login',req.url),303);
 try{await requireAdmin(user.id);}catch{return NextResponse.json({error:'FORBIDDEN'},{status:403});}
 const rate=await consumeRateLimit('admin-announcements:'+user.id,120,3600);
 if(!rate.allowed)return NextResponse.json({error:'RATE_LIMITED'},{status:429,headers:{'Retry-After':String(rate.retry_after_seconds)}});
 const form=await boundedForm(req,64000).catch(()=>null);if(!form)return new Response(null,{status:413});
 const action=String(form.get('action')??''),id=String(form.get('id')??'');
 if(action==='save'){
  const parsed=announcementPayload(form);if(parsed.error)return back(req,{error:parsed.error,...(isUuid(id)?{edit:id}:{})});
  const version=Number(form.get('version'));
  const {data,error}=await supabase.rpc('announcement_save',{p_id:isUuid(id)?id:null,p_payload:parsed.payload,p_version:Number.isSafeInteger(version)&&version>0?version:null});
  if(error)return back(req,{error:announcementErrorCode(error.message),...(isUuid(id)?{edit:id}:{})});
  if(form.get('publish')==='1'&&!isUuid(id)){
   const {error:e}=await supabase.rpc('announcement_set_status',{p_id:data,p_status:'published'});
   if(e)return back(req,{error:announcementErrorCode(e.message),edit:String(data)});
   return back(req,{saved:'published'});
  }
  return back(req,{saved:isUuid(id)?'updated':'draft'});
 }
 if(action==='status'){
  const status=String(form.get('status')??'');
  if(!isUuid(id)||!Object.values(STATUS_TRANSITIONS).flat().includes(status as never))return back(req,{error:'INVALID_TRANSITION'});
  const {error}=await supabase.rpc('announcement_set_status',{p_id:id,p_status:status});
  return error?back(req,{error:announcementErrorCode(error.message)}):back(req,{saved:status});
 }
 if(action==='authorize'||action==='revoke'){
  const target=String(form.get('user_id')??'');if(!isUuid(target))return back(req,{error:'INVALID_USER'});
  const {error}=await supabase.rpc('announcement_authorize',{p_user:target,p_grant:action==='authorize'});
  return error?back(req,{error:announcementErrorCode(error.message)}):back(req,{saved:action});
 }
 return back(req,{error:'INVALID_ACTION'});
}

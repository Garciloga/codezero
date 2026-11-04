import {createHash} from 'node:crypto';
import published from '../../../../lib/position-curricula/published.json' with {type:'json'};
import {getServerUser} from '../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {cleanOdAccount,cleanOdRequest,isOdUuid} from '../../../../lib/talent/on-demand';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const enabled=()=>process.env.TALENT_ENABLED==='1'&&process.env.TALENT_ON_DEMAND_ENABLED==='1';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{
 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
}});
async function context(){
 const {data:{user},error}=await getServerUser();
 if(error||!user?.id||!user.email||!user.email_confirmed_at)return null;
 const admin=createAdminSupabase();
 const {data:profile,error:profileError}=await admin.from('profiles')
  .select('status').eq('id',user.id).maybeSingle();
 if(profileError||profile?.status!=='active')return null;
 return {admin,user};
}
async function parse(req:Request){
 const len=Number(req.headers.get('content-length')||0);
 if(len>60000)return null;
 const text=await req.text();
 if(text.length>60000)return null;
 try{const obj=JSON.parse(text) as unknown;return obj&&typeof obj==='object'&&!Array.isArray(obj)?obj as Record<string,unknown>:null;}
 catch{return null;}
}
export async function GET(){
 if(!enabled())return reply({code:'TALENT_ON_DEMAND_DISABLED'},404);
 const ctx=await context();
 if(!ctx)return reply({code:'AUTH_REQUIRED'},401);
 const {data:account,error}=await ctx.admin.from('talent_od_accounts')
  .select('id,company_name,legal_name,tax_id,industry,company_size,website,contact_name,contact_role,contact_email,contact_phone,active')
  .eq('owner_user_id',ctx.user.id).maybeSingle();
 if(error)return reply({code:'TALENT_UNAVAILABLE'},503);
 if(!account)return reply({account:null,requests:[]});
 const rows=await ctx.admin.from('talent_od_requests')
  .select('id,modality,position_title,openings,confidentiality,salary_min,salary_max,salary_currency,brief,status,quote_terms,quoted_fee_cents,quoted_currency,quoted_fee_model,quote_version,accepted_at,deadline_at,created_at,updated_at')
  .eq('account_id',account.id).eq('requested_by',ctx.user.id)
  .order('created_at',{ascending:false}).limit(100);
 if(rows.error)return reply({code:'TALENT_UNAVAILABLE'},503);
 return reply({account,requests:rows.data??[]});
}
export async function POST(req:Request){
 if(!enabled())return reply({code:'TALENT_ON_DEMAND_DISABLED'},404);
 if(!isTrustedBrowserRequest(req))return reply({code:'FORBIDDEN_ORIGIN'},403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({code:'INVALID_MEDIA'},415);
 const ctx=await context();
 if(!ctx)return reply({code:'AUTH_REQUIRED'},401);
 let rate;
 try{rate=await consumeRateLimit('talent_od:'+ctx.user.id,15,3600);}
 catch{return reply({code:'RATE_UNAVAILABLE'},503);}
 if(!rate.allowed)return reply({code:'RATE_LIMITED'},429);
 const raw=await parse(req);
 if(!raw)return reply({code:'INVALID_INPUT'},400);
 if(raw.action==='account'){
  if(Object.keys(raw).some(k=>!['action','details'].includes(k)))return reply({code:'INVALID_INPUT'},400);
  const record=cleanOdAccount(raw.details,ctx.user.email!);
  if(!record)return reply({code:'INVALID_ACCOUNT'},400);
  const existing=await ctx.admin.from('talent_od_accounts').select('id,active,company_name,legal_name,tax_id')
    .eq('owner_user_id',ctx.user.id).maybeSingle();
  if(existing.error)return reply({code:'TALENT_UNAVAILABLE'},503);
  if(existing.data&&!existing.data.active)return reply({code:'ACCOUNT_DISABLED'},403);
  if(existing.data){
   const active=await ctx.admin.from('talent_od_requests').select('id').eq('account_id',existing.data.id)
    .in('status',['approved','in_progress','shortlist_ready','hired']).limit(1);
   if(active.error)return reply({code:'TALENT_UNAVAILABLE'},503);
   if(active.data?.length&&(existing.data.company_name!==record.company_name||
      existing.data.legal_name!==record.legal_name||existing.data.tax_id!==record.tax_id))
     return reply({code:'ACCOUNT_LEGAL_DETAILS_LOCKED'},409);
  }
  const saved=existing.data
   ? await ctx.admin.from('talent_od_accounts').update({...record,updated_at:new Date().toISOString()})
       .eq('id',existing.data.id).eq('owner_user_id',ctx.user.id).eq('active',true).select('id').single()
   : await ctx.admin.from('talent_od_accounts')
       .insert({...record,owner_user_id:ctx.user.id}).select('id').single();
  if(saved.error)return reply({code:'TALENT_UNAVAILABLE'},503);
  return reply({id:saved.data.id,status:'active'});
 }
 const account=await ctx.admin.from('talent_od_accounts').select('id,active')
  .eq('owner_user_id',ctx.user.id).maybeSingle();
 if(account.error)return reply({code:'TALENT_UNAVAILABLE'},503);
 if(!account.data?.active)return reply({code:'ACCOUNT_REQUIRED'},403);
 if(raw.action==='cancel'){
  if(Object.keys(raw).some(k=>!['action','requestId'].includes(k))||!isOdUuid(raw.requestId))
   return reply({code:'INVALID_INPUT'},400);
  const existing=await ctx.admin.from('talent_od_requests').select('id,status')
   .eq('id',raw.requestId).eq('account_id',account.data.id).eq('requested_by',ctx.user.id).maybeSingle();
  if(existing.error)return reply({code:'TALENT_UNAVAILABLE'},503);
  if(!existing.data||!['requested','quoted'].includes(existing.data.status))
   return reply({code:'CANNOT_CANCEL_ACTIVE_CONTRACT'},409);
  const result=await ctx.admin.from('talent_od_requests').update({
   status:'canceled',last_changed_by:ctx.user.id,updated_at:new Date().toISOString()
  }).eq('id',existing.data.id).eq('account_id',account.data.id).eq('status',existing.data.status)
   .select('id').maybeSingle();
  if(result.error)return reply({code:'TALENT_UNAVAILABLE'},503);
  if(!result.data)return reply({code:'CONFLICT'},409);
  return reply({id:result.data.id,status:'canceled'});
 }
 if(raw.action==='accept_quote'){
  if(Object.keys(raw).some(k=>!['action','requestId','version','confirmed'].includes(k))||
   !isOdUuid(raw.requestId)||!Number.isInteger(raw.version)||raw.confirmed!==true)
   return reply({code:'INVALID_INPUT'},400);
  const quote=await ctx.admin.from('talent_od_requests').select('id,modality,status,quote_terms,quoted_fee_cents,quoted_currency,quoted_fee_model,quote_version')
   .eq('id',raw.requestId).eq('account_id',account.data.id).eq('requested_by',ctx.user.id).maybeSingle();
  if(quote.error)return reply({code:'TALENT_UNAVAILABLE'},503);
  const q=quote.data;
  if(!q||q.status!=='quoted'||q.quote_version!==raw.version||!q.quote_terms||
     !q.quoted_fee_cents||!q.quoted_currency||
     q.quoted_fee_model!==(q.modality==='headhunting'?'success':'fixed'))
     return reply({code:'QUOTE_CHANGED_OR_NOT_AVAILABLE'},409);
  const now=new Date();
  // El compromiso de 30 días comienza solo cuando Garciloga inicia la búsqueda, no al aceptar.
  const done=await ctx.admin.from('talent_od_requests').update({
   status:'approved',accepted_at:now.toISOString(),
   updated_at:now.toISOString(),last_changed_by:ctx.user.id
  }).eq('id',q.id).eq('account_id',account.data.id).eq('status','quoted')
    .eq('quote_version',q.quote_version).select('id').maybeSingle();
  if(done.error)return reply({code:'TALENT_UNAVAILABLE'},503);
  if(!done.data)return reply({code:'QUOTE_CHANGED_OR_NOT_AVAILABLE'},409);
  return reply({id:done.data.id,status:'approved',deadlineAt:null});
 }
 if(raw.action!=='request'||Object.keys(raw).some(k=>!['action','details'].includes(k)))
  return reply({code:'INVALID_INPUT'},400);
 const body=cleanOdRequest(raw.details,published);
 if(!body)return reply({code:'INVALID_BRIEF'},400);
 const payload={...body,account_id:account.data.id,requested_by:ctx.user.id};
 const fingerprint=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
 // Antes del guard de dos búsquedas activas: un reintento idéntico no debe fallar por cuota.
 const replay=await ctx.admin.from('talent_od_requests').select('id,fingerprint')
  .eq('account_id',account.data.id).eq('requested_by',ctx.user.id)
  .eq('request_key',body.request_key).maybeSingle();
 if(replay.error)return reply({code:'TALENT_UNAVAILABLE'},503);
 if(replay.data)return replay.data.fingerprint===fingerprint
  ?reply({id:replay.data.id,status:'requested'})
  :reply({code:'IDEMPOTENCY_CONFLICT'},409);
 const created=await ctx.admin.from('talent_od_requests')
  .insert({...payload,fingerprint,last_changed_by:ctx.user.id}).select('id').single();
 if(!created.error)return reply({id:created.data.id,status:'requested'},201);
 if(created.error.message?.includes('TALENT_OD_MAX_TWO_ACTIVE'))return reply({code:'MAX_TWO_ACTIVE_REQUESTS'},409);
 if(created.error.code!=='23505')return reply({code:'TALENT_UNAVAILABLE'},503);
 const previous=await ctx.admin.from('talent_od_requests').select('id,fingerprint')
  .eq('account_id',account.data.id).eq('request_key',body.request_key).maybeSingle();
 if(previous.error||!previous.data)return reply({code:'TALENT_UNAVAILABLE'},503);
 if(previous.data.fingerprint!==fingerprint)return reply({code:'IDEMPOTENCY_CONFLICT'},409);
 return reply({id:previous.data.id,status:'requested'});
}

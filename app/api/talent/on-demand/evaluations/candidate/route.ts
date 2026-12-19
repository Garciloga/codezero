import {createHash} from 'node:crypto';
import {getServerUser} from '../../../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {normalizeEmail,contactHash} from '../../../../../../lib/talent/network/identity.ts';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{
 'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
const tokenValid=(token:unknown):token is string=>typeof token==='string'&&/^[A-Za-z0-9_-]{32}$/.test(token);
const policy='talent-od-evaluation-v1';
async function context(token:string){
 const {data:{user}}=await getServerUser();
 if(!user?.email||!user.email_confirmed_at)return {error:'LOGIN_REQUIRED',status:401} as const;
 const db=createAdminSupabase();
 const [profile,invite]=await Promise.all([
  db.from('profiles').select('status').eq('id',user.id).maybeSingle(),
  db.from('talent_od_evaluation_invites')
   .select('id,request_id,owner_user_id,email_hash,candidate_code,status,consent_version,expires_at,accepted_by,accepted_at,consent_expires_at,revoked_at')
   .eq('invite_hash',createHash('sha256').update(token).digest('hex')).maybeSingle()
 ]);
 if(profile.error||invite.error)return {error:'UNAVAILABLE',status:503} as const;
 if(profile.data?.status!=='active'||!invite.data)return {error:'INVITATION_NOT_FOUND',status:404} as const;
 const email=normalizeEmail(user.email);
 let userHash:string|null;
 try{userHash=email?contactHash(email):null;}catch{return {error:'CONTACT_HASH_UNAVAILABLE',status:503} as const;}
 if(!userHash||userHash!==invite.data.email_hash)return {error:'INVITATION_NOT_FOUND',status:404} as const;
 const [request,exercise,payment]=await Promise.all([
  db.from('talent_od_requests').select('id,status,position_title,service,account_id')
   .eq('id',invite.data.request_id).maybeSingle(),
  db.from('talent_od_exercises').select('prompt,rubric,state').eq('request_id',invite.data.request_id).maybeSingle(),
  db.from('talent_od_payments').select('status,purpose').eq('request_id',invite.data.request_id).maybeSingle()
 ]);
 if(request.error||exercise.error||payment.error)return {error:'UNAVAILABLE',status:503} as const;
 if(!request.data||request.data.service!=='talent_per_use')
  return {error:'EVALUATION_NOT_AVAILABLE',status:409} as const;
 // Bind the invitation owner to the *exact* enterprise account behind the request.
 const account=await db.from('talent_od_accounts').select('company_name')
  .eq('id',request.data.account_id).eq('owner_user_id',invite.data.owner_user_id).maybeSingle();
 if(account.error)return {error:'UNAVAILABLE',status:503} as const;
 if(!account.data)return {error:'INVITATION_NOT_FOUND',status:404} as const;
 const ready=['accepted','sourcing','shortlist','interviews'].includes(request.data.status)&&
  payment.data?.status==='paid'&&payment.data.purpose==='talent_per_use'&&
  !!exercise.data&&exercise.data.state==='published';
 return {db,user,invite:invite.data,request:request.data,account:account.data,exercise:exercise.data,ready} as const;
}
export async function GET(req:Request){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')return reply({code:'NOT_ENABLED'},404);
 const token=new URL(req.url).searchParams.get('token');
 if(!tokenValid(token))return reply({code:'INVITATION_NOT_FOUND'},404);
 const ctx=await context(token);
 if('error' in ctx)return reply({code:ctx.error},ctx.status);
 let submitted:{answer:string;submitted_at:string}|null=null;
 if(ctx.invite.status==='accepted'&&ctx.invite.accepted_by===ctx.user.id){
  const r=await ctx.db.from('talent_od_evaluation_responses').select('answer,submitted_at')
   .eq('request_id',ctx.request.id).eq('invite_id',ctx.invite.id)
   .eq('candidate_user_id',ctx.user.id).maybeSingle();
  if(r.error)return reply({code:'UNAVAILABLE'},503);
  submitted=r.data;
 }
 const consentValid=ctx.invite.status==='accepted'&&ctx.invite.accepted_by===ctx.user.id&&
  !!ctx.invite.consent_expires_at&&Date.parse(ctx.invite.consent_expires_at)>Date.now();
 const canAccept=ctx.ready&&ctx.invite.status==='invited'&&Date.parse(ctx.invite.expires_at)>Date.now();
 // Never return the private exercise after a decline, expiry or revocation.
 // A pending invitation is not consent: release the private exercise only after acceptance.
 const canReadExercise=ctx.ready&&consentValid;
 return reply({company:ctx.account.company_name,position:ctx.request.position_title,
  candidateCode:ctx.invite.candidate_code,status:ctx.invite.status,policyVersion:policy,
  prompt:canReadExercise?(ctx.exercise?.prompt??''):'',
  rubric:canReadExercise?(ctx.exercise?.rubric??[]):[],
  canAccept,
  canRevoke:ctx.invite.status==='accepted'&&ctx.invite.accepted_by===ctx.user.id,
  canSubmit:ctx.ready&&consentValid&&!submitted,submitted,consentExpiresAt:ctx.invite.consent_expires_at});
}
export async function POST(req:Request){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')return reply({code:'NOT_ENABLED'},404);
 if(![new URL(req.url).origin,process.env.NEXT_PUBLIC_APP_URL?new URL(process.env.NEXT_PUBLIC_APP_URL).origin:null].filter(Boolean).includes(req.headers.get('origin')??''))return reply({code:'FORBIDDEN_ORIGIN'},403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({code:'INVALID_MEDIA'},415);
 const raw=await req.text();if(raw.length>12000)return reply({code:'TOO_LARGE'},413);
 let data:Record<string,unknown>;
 try{data=JSON.parse(raw);if(!data||Array.isArray(data)||typeof data!=='object')throw Error();}
 catch{return reply({code:'INVALID_INPUT'},400);}
 if(Object.keys(data).some(k=>!['token','action','policyVersion','processing','sharing','answer'].includes(k))||
    !tokenValid(data.token)||!['accept','decline','revoke','submit'].includes(String(data.action)))
    return reply({code:'INVALID_INPUT'},400);
 const ctx=await context(data.token as string);
 if('error' in ctx)return reply({code:ctx.error},ctx.status);
 const limiter=await consumeRateLimit('talent-od-response:'+ctx.user.id,12,3600).catch(()=>null);
 if(!limiter)return reply({code:'RATE_UNAVAILABLE'},503);
 if(!limiter.allowed)return reply({code:'RATE_LIMITED'},429);
 if(data.action==='revoke'){
  if(ctx.invite.status!=='accepted'||ctx.invite.accepted_by!==ctx.user.id)
   return reply({code:'INVALID_TRANSITION'},409);
  const changed=await ctx.db.from('talent_od_evaluation_invites').update({
   status:'revoked',revoked_at:new Date().toISOString(),updated_at:new Date().toISOString()
  }).eq('id',ctx.invite.id).eq('status','accepted').eq('accepted_by',ctx.user.id)
   .select('id').maybeSingle();
  if(changed.error||!changed.data)return reply({code:'INVALID_TRANSITION'},409);
  return reply({status:'revoked'});
 }
 if(data.action==='submit'){
  if(!ctx.ready)return reply({code:'EVALUATION_NOT_AVAILABLE'},409);
  if(ctx.invite.status!=='accepted'||ctx.invite.accepted_by!==ctx.user.id||
   !ctx.invite.consent_expires_at||Date.parse(ctx.invite.consent_expires_at)<=Date.now())
   return reply({code:'CONSENT_REQUIRED'},409);
  const answer=typeof data.answer==='string'?data.answer.trim():'';
  if(answer.length<100||answer.length>10000)return reply({code:'INVALID_ANSWER'},400);
  const saved=await ctx.db.from('talent_od_evaluation_responses').insert({
   request_id:ctx.request.id,invite_id:ctx.invite.id,
   candidate_user_id:ctx.user.id,answer
  }).select('id').maybeSingle();
  if(saved.error||!saved.data)return reply({code:'RESPONSE_ALREADY_SUBMITTED_OR_REVOKED'},409);
  await ctx.db.from('talent_od_events').insert({request_id:ctx.request.id,event_type:'candidate_work_sample_submitted',
   detail:'La persona invitada envió su ejercicio privado para revisión humana',
   visibility:'client',actor_id:ctx.user.id});
  return reply({submitted:true,responseId:saved.data.id},201);
 }
 if(!ctx.ready)return reply({code:'EVALUATION_NOT_AVAILABLE'},409);
 if(ctx.invite.status!=='invited'||Date.parse(ctx.invite.expires_at)<=Date.now())
  return reply({code:'INVITATION_EXPIRED'},409);
 const accepting=data.action==='accept';
 if(accepting&&(data.policyVersion!==policy||data.processing!==true||data.sharing!==true))
  return reply({code:'EXPLICIT_CONSENT_REQUIRED'},400);
 const now=new Date();
 const changed=await ctx.db.from('talent_od_evaluation_invites').update({
  status:accepting?'accepted':'declined',
  accepted_by:accepting?ctx.user.id:null,accepted_at:accepting?now.toISOString():null,
  consent_expires_at:accepting?new Date(now.getTime()+90*86400000).toISOString():null,
  updated_at:now.toISOString()
 }).eq('id',ctx.invite.id).eq('status','invited').select('id').maybeSingle();
 if(changed.error||!changed.data)return reply({code:'INVALID_TRANSITION'},409);
 return reply({status:accepting?'accepted':'declined'});
}

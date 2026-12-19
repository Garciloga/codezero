import {createHash,randomBytes} from 'node:crypto';
import {getServerUser} from '../../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {contactHash,normalizeEmail} from '../../../../../lib/talent/network/identity.ts';
import {parseTalentRubric,scoreTalentCandidate} from '../../../../../lib/talent/on-demand-scoring';
import {validUUID} from '../../../../../lib/talent/on-demand';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{
 'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
async function context(){
 const {data:{user},error}=await getServerUser();
 if(error||!user?.email||!user.email_confirmed_at)return null;
 const db=createAdminSupabase();
 const [profile,account]=await Promise.all([
  db.from('profiles').select('status').eq('id',user.id).maybeSingle(),
  db.from('talent_od_accounts').select('id,contact_email').eq('owner_user_id',user.id).maybeSingle()
 ]);
 if(profile.error||account.error||profile.data?.status!=='active'||!account.data||
   account.data.contact_email.toLowerCase()!==user.email.toLowerCase())return null;
 return {user,db,account:account.data};
}
async function paidRequest(ctx:NonNullable<Awaited<ReturnType<typeof context>>>,requestId:string){
 const [request,payment]=await Promise.all([
  ctx.db.from('talent_od_requests').select('id,status,service,position_title').eq('id',requestId)
   .eq('owner_user_id',ctx.user.id).eq('account_id',ctx.account.id).maybeSingle(),
  ctx.db.from('talent_od_payments').select('status,purpose').eq('request_id',requestId).maybeSingle()
 ]);
 if(request.error||payment.error)throw Error('DATABASE_UNAVAILABLE');
 return request.data?.service==='talent_per_use'&&
  ['accepted','sourcing','shortlist','interviews'].includes(request.data.status)&&
  payment.data?.status==='paid'&&payment.data.purpose==='talent_per_use'?request.data:null;
}
function keysOkay(input:Record<string,unknown>,names:string[]){
 return Object.keys(input).every(key=>names.includes(key));
}
export async function GET(req:Request){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')return reply({code:'NOT_ENABLED'},404);
 const ctx=await context();if(!ctx)return reply({code:'AUTH_REQUIRED'},401);
 const requestId=new URL(req.url).searchParams.get('requestId');
 if(!validUUID(requestId))return reply({code:'INVALID_REQUEST'},400);
 let request;
 try{request=await paidRequest(ctx,requestId);}catch{return reply({code:'UNAVAILABLE'},503);}
 if(!request)return reply({code:'PAYMENT_REQUIRED'},403);
 const [exercise,invites,responses,reviews]=await Promise.all([
  ctx.db.from('talent_od_exercises').select('prompt,rubric,state,updated_at').eq('request_id',requestId).maybeSingle(),
  ctx.db.from('talent_od_evaluation_invites').select('id,request_id,candidate_code,status,expires_at,consent_expires_at,revoked_at')
   .eq('request_id',requestId).order('created_at',{ascending:false}).limit(10),
  ctx.db.from('talent_od_evaluation_responses').select('id,request_id,invite_id,answer,submitted_at')
   .eq('request_id',requestId).order('submitted_at',{ascending:false}).limit(10),
  ctx.db.from('talent_od_evaluation_reviews').select('id,request_id,response_id,rubric,ratings,weighted_score,reviewed_at')
   .eq('request_id',requestId).order('reviewed_at',{ascending:false}).limit(10)
 ]);
 if(exercise.error||invites.error||responses.error||reviews.error)return reply({code:'UNAVAILABLE'},503);
 const visible=new Set((invites.data??[]).filter(i=>i.status==='accepted'&&!i.revoked_at&&
  !!i.consent_expires_at&&Date.parse(i.consent_expires_at)>Date.now()).map(i=>i.id));
 const allowedResponses=(responses.data??[]).filter(r=>visible.has(r.invite_id));
 const allowedIds=new Set(allowedResponses.map(r=>r.id));
 return reply({request,exercise:exercise.data,invites:invites.data??[],
  responses:allowedResponses,reviews:(reviews.data??[]).filter(r=>allowedIds.has(r.response_id)),
  limit:10});
}
export async function POST(req:Request){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')return reply({code:'NOT_ENABLED'},404);
 if(![new URL(req.url).origin,process.env.NEXT_PUBLIC_APP_URL?new URL(process.env.NEXT_PUBLIC_APP_URL).origin:null].filter(Boolean).includes(req.headers.get('origin')??''))return reply({code:'FORBIDDEN_ORIGIN'},403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({code:'INVALID_MEDIA'},415);
 const ctx=await context();if(!ctx)return reply({code:'AUTH_REQUIRED'},401);
 const rate=await consumeRateLimit('talent-od-client-eval:'+ctx.user.id,30,3600).catch(()=>null);
 if(!rate)return reply({code:'RATE_UNAVAILABLE'},503);
 if(!rate.allowed)return reply({code:'RATE_LIMITED'},429);
 const raw=await req.text();if(raw.length>20000)return reply({code:'TOO_LARGE'},413);
 let data:Record<string,unknown>;
 try{data=JSON.parse(raw);if(!data||Array.isArray(data)||typeof data!=='object')throw Error();}
 catch{return reply({code:'INVALID_INPUT'},400);}
 if(!validUUID(data.requestId)||!['exercise','invite','review'].includes(String(data.action)))
  return reply({code:'INVALID_INPUT'},400);
 let request;
 try{request=await paidRequest(ctx,data.requestId);}catch{return reply({code:'UNAVAILABLE'},503);}
 if(!request)return reply({code:'PAYMENT_REQUIRED'},403);
 if(data.action==='exercise'){
  if(!keysOkay(data,['action','requestId','prompt','rubric'])||
    typeof data.prompt!=='string'||data.prompt.trim().length<80||data.prompt.length>6000)
   return reply({code:'INVALID_EXERCISE'},400);
  const rubric=parseTalentRubric(data.rubric);
  if(!rubric)return reply({code:'INVALID_RUBRIC'},400);
  const existing=await ctx.db.from('talent_od_exercises').select('request_id').eq('request_id',request.id).maybeSingle();
  if(existing.error)return reply({code:'UNAVAILABLE'},503);
  const record={request_id:request.id,owner_user_id:ctx.user.id,
   prompt:data.prompt.trim(),rubric,state:'published',updated_at:new Date().toISOString()};
  const save=existing.data?
   await ctx.db.from('talent_od_exercises').update(record).eq('request_id',request.id).select('request_id').maybeSingle():
   await ctx.db.from('talent_od_exercises').insert(record).select('request_id').maybeSingle();
  if(save.error||!save.data)return reply({code:'EXERCISE_LOCKED_OR_UNAVAILABLE'},409);
  await ctx.db.from('talent_od_events').insert({request_id:request.id,event_type:'evaluation_exercise_configured',
   detail:'Ejercicio y rúbrica ponderada publicados para evaluación por uso',visibility:'internal',actor_id:ctx.user.id});
  return reply({ok:true,requestId:request.id});
 }
 if(data.action==='invite'){
  if(!keysOkay(data,['action','requestId','candidateEmail','candidateCode']))
   return reply({code:'INVALID_INVITATION'},400);
  const email=typeof data.candidateEmail==='string'?normalizeEmail(data.candidateEmail):null;
  const code=typeof data.candidateCode==='string'?data.candidateCode.trim():'';
  if(!email||code.length<2||code.length>80||email===ctx.user.email?.toLowerCase())
   return reply({code:'INVALID_INVITATION'},400);
  const exercise=await ctx.db.from('talent_od_exercises').select('request_id')
   .eq('request_id',request.id).eq('state','published').maybeSingle();
  if(exercise.error)return reply({code:'UNAVAILABLE'},503);
  if(!exercise.data)return reply({code:'EXERCISE_REQUIRED'},409);
  let digest:string|null;
  try{digest=contactHash(email);}catch{return reply({code:'CONTACT_HASH_NOT_CONFIGURED'},503);}
  if(!digest)return reply({code:'INVALID_INVITATION'},400);
  const previous=await ctx.db.from('talent_od_evaluation_invites').select('id,status')
   .eq('request_id',request.id).eq('email_hash',digest).maybeSingle();
  if(previous.error)return reply({code:'UNAVAILABLE'},503);
  if(previous.data&&previous.data.status!=='declined')return reply({code:'INVITATION_ALREADY_EXISTS'},409);
  const token=randomBytes(24).toString('base64url');
  const changed={candidate_code:code,invite_hash:createHash('sha256').update(token).digest('hex'),
   expires_at:new Date(Date.now()+14*86400000).toISOString(),status:'invited',
   accepted_by:null,accepted_at:null,consent_expires_at:null,revoked_at:null,
   updated_at:new Date().toISOString()};
  const result=previous.data?
   await ctx.db.from('talent_od_evaluation_invites').update(changed)
    .eq('id',previous.data.id).eq('status','declined').select('id').maybeSingle():
   await ctx.db.from('talent_od_evaluation_invites').insert({
    ...changed,request_id:request.id,owner_user_id:ctx.user.id,email_hash:digest,issued_by:ctx.user.id
   }).select('id').maybeSingle();
  if(result.error||!result.data)return reply({code:'INVITATION_LIMIT_OR_CONFLICT'},409);
  await ctx.db.from('talent_od_events').insert({request_id:request.id,event_type:'evaluation_invitation_created',
   detail:'Se emitió una invitación privada para una evaluación por uso',visibility:'internal',actor_id:ctx.user.id});
  return reply({id:result.data.id,
   privateUrl:'/talent/on-demand/evaluacion?token='+token,expiresAt:changed.expires_at},201);
 }
 if(data.action==='review'){
  if(!keysOkay(data,['action','requestId','responseId','ratings'])||!validUUID(data.responseId))
   return reply({code:'INVALID_REVIEW'},400);
  const [exercise,response]=await Promise.all([
   ctx.db.from('talent_od_exercises').select('rubric').eq('request_id',request.id).maybeSingle(),
   ctx.db.from('talent_od_evaluation_responses').select('id,invite_id').eq('request_id',request.id)
    .eq('id',data.responseId).maybeSingle()
  ]);
  if(exercise.error||response.error)return reply({code:'UNAVAILABLE'},503);
  if(!exercise.data||!response.data)return reply({code:'REVIEW_NOT_FOUND'},404);
  const invite=await ctx.db.from('talent_od_evaluation_invites')
   .select('status,revoked_at,consent_expires_at').eq('id',response.data.invite_id)
   .eq('request_id',request.id).maybeSingle();
  if(invite.error)return reply({code:'UNAVAILABLE'},503);
  if(!invite.data||invite.data.status!=='accepted'||invite.data.revoked_at||
   !invite.data.consent_expires_at||Date.parse(invite.data.consent_expires_at)<=Date.now())
   return reply({code:'CONSENT_REVOKED'},409);
  const rubric=parseTalentRubric(exercise.data.rubric);
  const scored=rubric?scoreTalentCandidate(rubric,data.ratings):null;
  if(!scored)return reply({code:'INVALID_EVIDENCE_OR_SCORES'},400);
  const saved=await ctx.db.from('talent_od_evaluation_reviews').insert({
   request_id:request.id,response_id:response.data.id,reviewer_user_id:ctx.user.id,
   rubric,ratings:scored.evidence,weighted_score:scored.weighted
  }).select('id,weighted_score').maybeSingle();
  if(saved.error||!saved.data)return reply({code:'REVIEW_ALREADY_EXISTS_OR_REVOKED'},409);
  await ctx.db.from('talent_od_events').insert({request_id:request.id,event_type:'evaluation_human_review',
   detail:'Evaluación humana ponderada registrada con evidencias',visibility:'internal',actor_id:ctx.user.id});
  return reply({reviewId:saved.data.id,weightedScore:saved.data.weighted_score},201);
 }
 return reply({code:'UNKNOWN_ACTION'},400);
}

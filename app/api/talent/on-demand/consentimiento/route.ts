import {createHash} from 'node:crypto';
import {createAdminSupabase} from '../../../../../lib/admin';
import {getServerUser} from '../../../../../lib/supabase-server';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {contactHash,normalizeEmail} from '../../../../../lib/talent/network/identity.ts';
import {candidateShareEligible} from '../../../../../lib/talent/employer-shortlists';
import type {Candidate} from '../../../../../lib/talent/network/model.ts';

export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{
 'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
const tokenValid=(token:unknown):token is string=>typeof token==='string'&&/^[A-Za-z0-9_-]{32}$/.test(token);
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const policyVersion='talent-od-client-share-v1';
async function context(token:string){
 const {data:{user}}=await getServerUser();
 if(!user?.email||!user.email_confirmed_at)return {error:'SIGN_IN_REQUIRED',status:401} as const;
 const db=createAdminSupabase();
 const invite=await db.from('talent_od_candidate_invites')
  .select('id,request_id,candidate_id,status,consent_policy,invite_expires_at,consent_expires_at,accepted_at,accepted_by,revoked_at')
  .eq('invite_hash',hash(token)).maybeSingle();
 if(invite.error)return {error:'UNAVAILABLE',status:503} as const;
 if(!invite.data)return {error:'INVITATION_NOT_FOUND',status:404} as const;
 const [candidate,req,profile]=await Promise.all([
  db.from('talent_network_candidates').select('id,email_hash,status,consents,display_name,skills,source,source_id')
   .eq('id',invite.data.candidate_id).maybeSingle(),
  db.from('talent_od_requests').select('id,account_id,owner_user_id,position_title,status,confidentiality')
   .eq('id',invite.data.request_id).maybeSingle(),
  db.from('profiles').select('status').eq('id',user.id).maybeSingle(),
 ]);
 if(candidate.error||req.error||profile.error)return {error:'UNAVAILABLE',status:503} as const;
 if(!candidate.data||!req.data||profile.data?.status!=='active')return {error:'INVITATION_NOT_FOUND',status:404} as const;
 if(candidate.data.email_hash!==contactHash(normalizeEmail(user.email)))
  return {error:'INVITATION_NOT_FOUND',status:404} as const;
 // Bind each invitation to the verified employer account behind the exact request.
 const account=await db.from('talent_od_accounts').select('company_name')
  .eq('id',req.data.account_id).eq('owner_user_id',req.data.owner_user_id).maybeSingle();
 if(account.error)return {error:'UNAVAILABLE',status:503} as const;
 if(!account.data)return {error:'INVITATION_NOT_FOUND',status:404} as const;
 return {db,user,invite:invite.data,candidate:candidate.data as Candidate,
  request:req.data,companyName:account.data.company_name} as const;
}
export async function GET(request:Request){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')return reply({code:'NOT_ENABLED'},404);
 const token=new URL(request.url).searchParams.get('token');
 if(!tokenValid(token))return reply({code:'INVITATION_NOT_FOUND'},404);
 const c=await context(token);
 if('error' in c)return reply({code:c.error},c.status);
 return reply({company:c.companyName,position:c.request.position_title,
  status:c.invite.status,policyVersion,expiresAt:c.invite.invite_expires_at,
  canAccept:c.invite.status==='invited'&&Date.parse(c.invite.invite_expires_at)>Date.now()&&
    candidateShareEligible(c.candidate)&&!['closed','canceled'].includes(c.request.status),
  canRevoke:c.invite.status==='accepted'&&c.invite.accepted_by===c.user.id,
  consentExpiresAt:c.invite.consent_expires_at});
}
export async function POST(request:Request){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')return reply({code:'NOT_ENABLED'},404);
 if(![new URL(request.url).origin,process.env.NEXT_PUBLIC_APP_URL?new URL(process.env.NEXT_PUBLIC_APP_URL).origin:null].filter(Boolean).includes(request.headers.get('origin')??''))return reply({code:'FORBIDDEN_ORIGIN'},403);
 const input=await request.text();if(input.length>2000)return reply({code:'INVALID_INPUT'},413);
 let data:Record<string,unknown>;
 try{data=JSON.parse(input);if(!data||typeof data!=='object'||Array.isArray(data))throw Error();}
 catch{return reply({code:'INVALID_INPUT'},400);}
 if(Object.keys(data).some(k=>!['token','decision','policyVersion','processing','sharing'].includes(k))||
  !tokenValid(data.token)||!['accept','decline','revoke'].includes(String(data.decision)))
  return reply({code:'INVALID_INPUT'},400);
 const c=await context(data.token as string);
 if('error' in c)return reply({code:c.error},c.status);
 const limiter=await consumeRateLimit('talent-od-candidate-consent:'+c.user.id,15,3600).catch(()=>null);
 if(!limiter)return reply({code:'RATE_UNAVAILABLE'},503);
 if(!limiter.allowed)return reply({code:'RATE_LIMITED'},429);
 if(data.decision==='revoke'){
  if(c.invite.status!=='accepted'||c.invite.accepted_by!==c.user.id)
   return reply({code:'INVALID_TRANSITION'},409);
  const changed=await c.db.from('talent_od_candidate_invites').update({
   status:'revoked',revoked_at:new Date().toISOString(),updated_at:new Date().toISOString()
  }).eq('id',c.invite.id).eq('status','accepted').eq('accepted_by',c.user.id)
   .select('id').maybeSingle();
  if(changed.error||!changed.data)return reply({code:'INVALID_TRANSITION'},409);
  return reply({status:'revoked'});
 }
 if(c.invite.status!=='invited'||Date.parse(c.invite.invite_expires_at)<=Date.now()||
  ['closed','canceled'].includes(c.request.status))return reply({code:'INVITATION_EXPIRED'},409);
 const accepting=data.decision==='accept';
 if(accepting&&(data.policyVersion!==policyVersion||data.processing!==true||data.sharing!==true||
  !candidateShareEligible(c.candidate)))return reply({code:'EXPLICIT_CONSENT_REQUIRED'},409);
 const now=new Date();
 const changed=await c.db.from('talent_od_candidate_invites').update({
  status:accepting?'accepted':'declined',
  accepted_at:accepting?now.toISOString():null,accepted_by:accepting?c.user.id:null,
  consent_expires_at:accepting?new Date(now.getTime()+90*86400000).toISOString():null,
  updated_at:now.toISOString()
 }).eq('id',c.invite.id).eq('status','invited').select('id').maybeSingle();
 if(changed.error||!changed.data)return reply({code:'INVALID_TRANSITION'},409);
 return reply({status:accepting?'accepted':'declined'});
}

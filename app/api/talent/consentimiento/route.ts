import {createHash} from 'node:crypto';
import {createAdminSupabase} from '../../../../lib/admin';
import {getServerUser} from '../../../../lib/supabase-server';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {normalizeEmail,contactHash} from '../../../../lib/talent/network/identity.ts';
import {candidatePrivacyVersion,candidateShareEligible} from '../../../../lib/talent/employer-shortlists';
import type {Candidate} from '../../../../lib/talent/network/model.ts';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
const tokenOk=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{32}$/.test(v);
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
async function verified(token:string){
 const {data:{user}}=await getServerUser();
 if(!user?.email||!user.email_confirmed_at)return {error:'TALENT_SIGN_IN_REQUIRED',status:401} as const;
 const email=normalizeEmail(user.email);
 if(!email)return {error:'TALENT_FORBIDDEN',status:403} as const;
 const admin=createAdminSupabase();
 const link=await admin.from('talent_employer_candidate_links').select(
  'id,request_id,candidate_id,consent_status,consent_policy_version,invite_expires_at,consented_at,revoked_at,published_at,evidence_sharing_granted_at,evidence_sharing_revoked_at'
 ).eq('invite_hash',digest(token)).maybeSingle();
 if(link.error)return {error:'TALENT_UNAVAILABLE',status:503} as const;
 if(!link.data)return {error:'TALENT_NOT_FOUND',status:404} as const;
 const [candidate,request,profile]=await Promise.all([
  admin.from('talent_network_candidates').select('id,display_name,email_hash,status,consents,skills,source,source_id').eq('id',link.data.candidate_id).maybeSingle(),
  admin.from('talent_employer_requests').select('id,organization_id,position_title,status').eq('id',link.data.request_id).maybeSingle(),
  admin.from('profiles').select('status').eq('id',user.id).maybeSingle(),
 ]);
 if(candidate.error||request.error||profile.error)return {error:'TALENT_UNAVAILABLE',status:503} as const;
 if(!candidate.data||!request.data||profile.data?.status!=='active')return {error:'TALENT_NOT_FOUND',status:404} as const;
 if(candidate.data.email_hash!==contactHash(email))return {error:'TALENT_NOT_FOUND',status:404} as const;

 const company=await admin.from('organizations').select('name').eq('id',request.data.organization_id).maybeSingle();
 if(company.error||!company.data)return {error:'TALENT_UNAVAILABLE',status:503} as const;
 return {admin,user,link:link.data,candidate:candidate.data as Candidate,request:request.data,company:company.data.name} as const;
}
export async function GET(req:Request){
 const token=new URL(req.url).searchParams.get('token');
 if(!tokenOk(token))return reply({code:'TALENT_NOT_FOUND'},404);
 const ctx=await verified(token);
 if('error' in ctx)return reply({code:ctx.error},ctx.status);
 return reply({
  positionTitle:ctx.request.position_title,company:ctx.company,
  status:ctx.link.consent_status,consentPolicyVersion:ctx.link.consent_policy_version,
  expiresAt:ctx.link.invite_expires_at,
  eligible:candidateShareEligible(ctx.candidate),
  canAccept:ctx.link.consent_status==='invited'&&!['canceled','rejected','completed'].includes(ctx.request.status)&&Date.parse(ctx.link.invite_expires_at)>Date.now()&&candidateShareEligible(ctx.candidate),
  canRevoke:ctx.link.consent_status==='accepted',
  evidenceSharing:ctx.link.consent_status==='accepted'&&!!ctx.link.evidence_sharing_granted_at&&!ctx.link.evidence_sharing_revoked_at,
 });
}
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return reply({code:'TALENT_FORBIDDEN'},403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({code:'TALENT_INVALID_INPUT'},415);
 const raw=await req.text();if(raw.length>1500)return reply({code:'TALENT_INVALID_INPUT'},413);
 let input:unknown;try{input=JSON.parse(raw);}catch{return reply({code:'TALENT_INVALID_INPUT'},400);}
 if(!input||typeof input!=='object'||Array.isArray(input))return reply({code:'TALENT_INVALID_INPUT'},400);
 const r=input as Record<string,unknown>;
 if(Object.keys(r).some(k=>!['token','decision','processing','sharing','policyVersion','evidenceSharing'].includes(k))||
  !tokenOk(r.token)||!['accept','decline','revoke','grant_evidence','revoke_evidence'].includes(String(r.decision)))return reply({code:'TALENT_INVALID_INPUT'},400);
 const ctx=await verified(r.token as string);
 if('error' in ctx)return reply({code:ctx.error},ctx.status);
 if(!(await consumeRateLimit('talent-private-consent:'+ctx.user.id,20,3600)).allowed)return reply({code:'RATE_LIMITED'},429);
 const accept=r.decision==='accept',decline=r.decision==='decline';
 if(r.decision==='grant_evidence'||r.decision==='revoke_evidence'){
  if(ctx.link.consent_status!=='accepted')return reply({code:'TALENT_INVALID_TRANSITION'},409);
  if(r.decision==='grant_evidence'&&
     (r.evidenceSharing!==true||r.policyVersion!==candidatePrivacyVersion||!candidateShareEligible(ctx.candidate)))
   return reply({code:'TALENT_CONSENT_REQUIRED'},400);
  const grant=r.decision==='grant_evidence';
  const {data,error}=await ctx.admin.from('talent_employer_candidate_links').update({
   evidence_sharing_granted_at:grant?new Date().toISOString():ctx.link.evidence_sharing_granted_at,
   evidence_sharing_revoked_at:grant?null:new Date().toISOString(),
   changed_by:ctx.user.id,updated_at:new Date().toISOString()
  }).eq('id',ctx.link.id).eq('consent_status','accepted').select('id').maybeSingle();
  if(error)return reply({code:'TALENT_UNAVAILABLE'},503);
  if(!data)return reply({code:'TALENT_INVALID_TRANSITION'},409);
  return reply({status:'accepted',evidenceSharing:grant});
 }
 if(accept&&(r.processing!==true||r.sharing!==true||r.policyVersion!==candidatePrivacyVersion))return reply({code:'TALENT_CONSENT_REQUIRED'},400);
 if(accept&&!candidateShareEligible(ctx.candidate))return reply({code:'TALENT_CONSENT_WITHDRAWN'},409);
 if((accept||decline)&&['canceled','rejected','completed'].includes(ctx.request.status))return reply({code:'TALENT_CLOSED'},409);
 if((accept||decline)&&(ctx.link.consent_status!=='invited'||Date.parse(ctx.link.invite_expires_at)<=Date.now()))
  return reply({code:'TALENT_INVITATION_EXPIRED'},409);
 if(r.decision==='revoke'&&ctx.link.consent_status!=='accepted')return reply({code:'TALENT_INVALID_TRANSITION'},409);
 const status=accept?'accepted':decline?'declined':'revoked';
 const changed=await ctx.admin.from('talent_employer_candidate_links').update({
  consent_status:status,consented_at:accept?new Date().toISOString():ctx.link.consented_at,
  consented_by:accept?ctx.user.id:null,
  evidence_sharing_revoked_at:r.decision==='revoke'?new Date().toISOString():null,
  revoked_at:r.decision==='revoke'?new Date().toISOString():null,
  published_at:null,changed_by:ctx.user.id,updated_at:new Date().toISOString()
 }).eq('id',ctx.link.id).eq('consent_status',accept||decline?'invited':'accepted')
 .select('id').maybeSingle();
 if(changed.error)return reply({code:'TALENT_UNAVAILABLE'},503);
 if(!changed.data)return reply({code:'TALENT_INVALID_TRANSITION'},409);
 return reply({status,submitted:true});
}

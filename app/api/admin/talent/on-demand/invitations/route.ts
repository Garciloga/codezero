import {createHash,randomBytes} from 'node:crypto';
import {getServerUser} from '../../../../../../lib/supabase-server';
import {createAdminSupabase,requireOwner} from '../../../../../../lib/admin';
import {supportSession} from '../../../../../../lib/support-session';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {candidateInviteEligible} from '../../../../../../lib/talent/employer-shortlists';
import type {Candidate} from '../../../../../../lib/talent/network/model.ts';
import {validUUID} from '../../../../../../lib/talent/on-demand';

export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{
 'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
async function ownerContext(){
 const {data:{user}}=await getServerUser();
 if(!user?.id||!user.email_confirmed_at)return null;
 try{await requireOwner(user.id);}catch{return null;}
 if(await supportSession())return null;
 return {user,db:createAdminSupabase()};
}
export async function GET(){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')return reply({code:'NOT_ENABLED'},404);
 const ctx=await ownerContext();if(!ctx)return reply({code:'FORBIDDEN'},403);
 const [candidates,invites]=await Promise.all([
  ctx.db.from('talent_network_candidates').select('id,display_name,skills,email_hash,status,consents,source,source_id')
   .neq('status','suppressed').order('created_at',{ascending:false}).limit(250),
  ctx.db.from('talent_od_candidate_invites').select('id,request_id,candidate_id,status,invite_expires_at,consent_expires_at,accepted_at,revoked_at')
   .order('created_at',{ascending:false}).limit(500),
 ]);
 if(candidates.error||invites.error)return reply({code:'UNAVAILABLE'},503);
 return reply({candidates:(candidates.data??[]).filter(c=>candidateInviteEligible(c as Candidate))
  .map(c=>({id:c.id,name:c.display_name,skills:(c.skills??[]).slice(0,12)})),
  invitations:invites.data??[]});
}
export async function POST(request:Request){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')return reply({code:'NOT_ENABLED'},404);
 if(![new URL(request.url).origin,process.env.NEXT_PUBLIC_APP_URL?new URL(process.env.NEXT_PUBLIC_APP_URL).origin:null].filter(Boolean).includes(request.headers.get('origin')??''))return reply({code:'FORBIDDEN_ORIGIN'},403);
 const ctx=await ownerContext();if(!ctx)return reply({code:'FORBIDDEN'},403);
 const limiter=await consumeRateLimit('talent-od-invite:'+ctx.user.id,30,3600).catch(()=>null);
 if(!limiter)return reply({code:'RATE_UNAVAILABLE'},503);
 if(!limiter.allowed)return reply({code:'RATE_LIMITED'},429);
 const text=await request.text();if(text.length>2000)return reply({code:'INVALID_INPUT'},413);
 let body:Record<string,unknown>;
 try{body=JSON.parse(text);if(!body||Array.isArray(body)||typeof body!=='object')throw Error();}
 catch{return reply({code:'INVALID_INPUT'},400);}
 if(Object.keys(body).some(k=>!['requestId','candidateId'].includes(k))||
    !validUUID(body.requestId)||!validUUID(body.candidateId))return reply({code:'INVALID_INPUT'},400);
 const [caseRow,candidate,existing]=await Promise.all([
  ctx.db.from('talent_od_requests').select('id,status,service').eq('id',body.requestId).maybeSingle(),
  ctx.db.from('talent_network_candidates').select('id,display_name,email_hash,status,consents,source,source_id,skills')
   .eq('id',body.candidateId).maybeSingle(),
  ctx.db.from('talent_od_candidate_invites').select('id,status').eq('request_id',body.requestId)
   .eq('candidate_id',body.candidateId).maybeSingle()
 ]);
 if(caseRow.error||candidate.error||existing.error)return reply({code:'UNAVAILABLE'},503);
 if(!caseRow.data||!['accepted','sourcing','shortlist','interviews'].includes(caseRow.data.status))
  return reply({code:'REQUEST_NOT_ACTIVE'},409);
 if(!candidateInviteEligible(candidate.data as Candidate|null))return reply({code:'CANDIDATE_CONSENT_REQUIRED'},409);
 if(existing.data?.status==='accepted')return reply({code:'ALREADY_CONSENTED'},409);
 const token=randomBytes(24).toString('base64url');
 const details={invite_hash:hash(token),status:'invited',invite_expires_at:new Date(Date.now()+14*86400000).toISOString(),
  consent_expires_at:null,accepted_at:null,accepted_by:null,revoked_at:null,
  updated_at:new Date().toISOString()};
 const saved=existing.data?
  await ctx.db.from('talent_od_candidate_invites').update(details).eq('id',existing.data.id)
   .eq('status',existing.data.status).select('id').maybeSingle():
  await ctx.db.from('talent_od_candidate_invites').insert({...details,request_id:body.requestId,
   candidate_id:body.candidateId,created_by:ctx.user.id}).select('id').maybeSingle();
 if(saved.error||!saved.data)return reply({code:'INVITATION_CONFLICT'},409);
 return reply({invitationId:saved.data.id,
  privateUrl:'/talent/on-demand/consentimiento?token='+token,
  expiresAt:details.invite_expires_at,message:'Comparte este enlace de manera privada. Se muestra una sola vez.'},201);
}

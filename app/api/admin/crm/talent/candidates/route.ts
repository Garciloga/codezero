import {randomBytes,createHash} from 'node:crypto';
import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {candidateInviteEligible,candidateShareEligible,candidatePrivacyVersion} from '../../../../../../lib/talent/employer-shortlists';
import type {Candidate} from '../../../../../../lib/talent/network/model.ts';
export const runtime='nodejs';
const error=(code:string,status=400)=>Response.json({code},{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return error('TALENT_FORBIDDEN',403);
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return error('TALENT_FORBIDDEN',403);
 if(!(await consumeRateLimit('talent-b2b-owner:'+staff.user.id,60,3600)).allowed)return error('RATE_LIMITED',429);
 if(Number(req.headers.get('content-length')||0)>5000)return error('TALENT_INVALID_INPUT',413);
 const form=await req.formData();
 const requestId=String(form.get('requestId')??''),candidateId=String(form.get('candidateId')??''),
  linkId=String(form.get('linkId')??''),action=String(form.get('action')??'');
 if(!isUuid(requestId)||!['invite','publish','unpublish'].includes(action))return error('TALENT_INVALID_INPUT');
 if(action==='invite'&&!isUuid(candidateId)||action!=='invite'&&!isUuid(linkId))return error('TALENT_INVALID_INPUT');
 const admin=createAdminSupabase();
 const requested=await admin.from('talent_employer_requests').select('id,organization_id,status')
  .eq('id',requestId).maybeSingle();
 if(requested.error)return error('TALENT_UNAVAILABLE',503);
 if(!requested.data||!['in_progress','shortlist_ready'].includes(requested.data.status))return error('TALENT_INVALID_TRANSITION',409);
 const back=(result:string,extra?:Record<string,string>)=>{
  const u=new URL('/admin/crm/talent',req.url);u.searchParams.set('result',result);u.searchParams.set('case',requestId);
  for(const [k,v] of Object.entries(extra??{}))u.searchParams.set(k,v);
  return NextResponse.redirect(u,303);
 };
 if(action==='invite'){
  const c=await admin.from('talent_network_candidates')
   .select('id,display_name,email_hash,status,consents,skills,source,source_id').eq('id',candidateId).maybeSingle();
  if(c.error)return error('TALENT_UNAVAILABLE',503);
  if(!candidateInviteEligible(c.data as Candidate|null))return error('TALENT_CANDIDATE_CONSENT_REQUIRED',409);
  const token=randomBytes(24).toString('base64url');
  const hash=createHash('sha256').update(token).digest('hex');
  const inserted=await admin.from('talent_employer_candidate_links').insert({
   request_id:requestId,candidate_id:candidateId,invited_by:staff.user.id,
   invite_hash:hash,invite_expires_at:new Date(Date.now()+14*86400000).toISOString(),
   consent_status:'invited',consent_policy_version:candidatePrivacyVersion,changed_by:staff.user.id
  }).select('id').single();
  if(inserted.error)return error(inserted.error.code==='23505'?'TALENT_ALREADY_INVITED':'TALENT_UNAVAILABLE',inserted.error.code==='23505'?409:503);
  const audit=await admin.from('talent_employer_candidate_events').insert({
   link_id:inserted.data.id,actor_id:staff.user.id,action:'invite',policy_version:candidatePrivacyVersion
  });
  if(audit.error)return back('audit_failed');
  return back('invited',{invite:token});
 }
 const link=await admin.from('talent_employer_candidate_links').select('id,candidate_id,consent_status,published_at')
   .eq('id',linkId).eq('request_id',requestId).maybeSingle();
 if(link.error)return error('TALENT_UNAVAILABLE',503);
 if(!link.data)return error('TALENT_NOT_FOUND',404);
 if(action==='publish'){
  if(link.data.consent_status!=='accepted'||link.data.published_at)return error('TALENT_INVALID_TRANSITION',409);
  const c=await admin.from('talent_network_candidates').select('id,status,consents,skills,source,source_id')
   .eq('id',link.data.candidate_id).maybeSingle();
  if(c.error)return error('TALENT_UNAVAILABLE',503);
  if(!candidateShareEligible(c.data as Candidate|null))return error('TALENT_CONSENT_WITHDRAWN',409);
 }
 const changed=await admin.from('talent_employer_candidate_links').update({
  published_at:action==='publish'?new Date().toISOString():null,
  changed_by:staff.user.id,updated_at:new Date().toISOString()
 }).eq('id',linkId).eq('request_id',requestId).eq('consent_status','accepted')
 .select('id').maybeSingle();
 if(changed.error)return error('TALENT_UNAVAILABLE',503);
 if(!changed.data)return error('TALENT_INVALID_TRANSITION',409);
 const audit=await admin.from('talent_employer_candidate_events').insert({
  link_id:linkId,actor_id:staff.user.id,action:action as 'publish'|'unpublish',policy_version:candidatePrivacyVersion
 });
 if(audit.error)return back('audit_failed');
 return back(action==='publish'?'published':'unpublished');
}

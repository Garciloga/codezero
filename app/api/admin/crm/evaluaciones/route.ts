import {NextResponse} from 'next/server';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {createAdminSupabase} from '../../../../../lib/admin';
import {candidateShareEligible} from '../../../../../lib/talent/employer-shortlists';
import type {Candidate} from '../../../../../lib/talent/network/model.ts';

export const runtime='nodejs';
const fail=(code:string,status:number)=>Response.json({code},{status,headers:{'Cache-Control':'no-store'}});
const choices=new Set(['pending','recommend','consider','not_recommended']);
const lines=(value:string)=>value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,11);
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return fail('TALENT_FORBIDDEN',403);
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return fail('TALENT_FORBIDDEN',403);
 if(!(await consumeRateLimit('talent-assessment-owner:'+staff.user.id,25,3600)).allowed)return fail('RATE_LIMITED',429);
 if(Number(req.headers.get('content-length')||0)>16000)return fail('TALENT_INVALID_INPUT',413);
 const data=await req.formData();
 const requestId=String(data.get('requestId')??''),linkId=String(data.get('linkId')??'');
 const outcome=String(data.get('outcome')??''),rationale=String(data.get('rationale')??'').trim();
 const evidenceSummary=String(data.get('evidenceSummary')??'').trim();
 const strengths=lines(String(data.get('strengths')??'')),gaps=lines(String(data.get('gaps')??''));
 if(!isUuid(requestId)||!isUuid(linkId)||!choices.has(outcome)
  ||rationale.length<25||rationale.length>5000||evidenceSummary.length<15||evidenceSummary.length>4000
  ||strengths.length>10||gaps.length>10||[...strengths,...gaps].some(x=>x.length>300))
  return fail('TALENT_INVALID_INPUT',400);
 const db=createAdminSupabase();
 const [request,link]=await Promise.all([
  db.from('talent_employer_requests').select('id,organization_id,status').eq('id',requestId).maybeSingle(),
  db.from('talent_employer_candidate_links').select('id,request_id,candidate_id,consent_status').eq('id',linkId).eq('request_id',requestId).maybeSingle()
 ]);
 if(request.error||link.error)return fail('TALENT_UNAVAILABLE',503);
 if(!request.data||!link.data)return fail('TALENT_NOT_FOUND',404);
 if(link.data.consent_status!=='accepted')return fail('TALENT_CONSENT_REQUIRED',409);
 const candidate=await db.from('talent_network_candidates').select('id,status,consents,skills,source,source_id').eq('id',link.data.candidate_id).maybeSingle();
 if(candidate.error)return fail('TALENT_UNAVAILABLE',503);
 if(!candidateShareEligible(candidate.data as Candidate|null))return fail('TALENT_CONSENT_WITHDRAWN',409);
 if(outcome!=='pending'){
  const [evidence,sessions]=await Promise.all([
   db.from('talent_employer_case_evidence').select('id',{count:'exact',head:true}).eq('request_id',requestId).eq('link_id',linkId).not('reviewed_at','is',null),
   db.from('talent_employer_case_sessions').select('id',{count:'exact',head:true}).eq('request_id',requestId).eq('link_id',linkId).eq('status','completed')
  ]);
  if(evidence.error||sessions.error)return fail('TALENT_UNAVAILABLE',503);
  if((evidence.count??0)+(sessions.count??0)===0)return fail('TALENT_REVIEWED_EVIDENCE_REQUIRED',409);
 }
 const added=await db.from('talent_employer_assessment_recommendations').insert({
  request_id:requestId,link_id:linkId,reviewer_id:staff.user.id,
  outcome,strengths,gaps,rationale,evidence_summary:evidenceSummary
 }).select('id').single();
 if(added.error){
  // A consent withdrawal between the initial read and INSERT is rejected by Postgres.
  if(added.error.code==='23514'&&/^TALENT_ASSESSMENT_(CURRENT_CONSENT_REQUIRED|POOL_CONSENT_REQUIRED)/.test(added.error.message))
   return fail('TALENT_CONSENT_WITHDRAWN',409);
  return fail('TALENT_RECOMMENDATION_UNAVAILABLE',503);
 }
 const target=new URL('/admin/crm/evaluaciones',req.url);
 target.searchParams.set('case',requestId);target.searchParams.set('result','saved');
 return NextResponse.redirect(target,303);
}

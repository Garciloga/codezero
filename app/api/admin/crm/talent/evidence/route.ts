import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {candidateShareEligible} from '../../../../../../lib/talent/employer-shortlists';
import {hasConsent} from '../../../../../../lib/talent/network/consent.ts';
import {simulationCard} from '../../../../../../lib/talent/hiring/adapters';
import type {Candidate} from '../../../../../../lib/talent/network/model.ts';

export const runtime='nodejs';
type CaseSource='manual'|'talent05'|'talent06'|'talent_interview';
type CaseKind='interview'|'assessment'|'roleplay';
const kindFor:Record<CaseSource,CaseKind|null>={manual:null,talent05:'assessment',talent06:'roleplay',talent_interview:'interview'};
const fail=(code:string,status=400)=>Response.json({code},{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
 if(process.env.TALENT_ENABLED!=='1')return fail('TALENT_DISABLED',404);
 if(!isTrustedBrowserRequest(req))return fail('TALENT_FORBIDDEN',403);
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return fail('TALENT_FORBIDDEN',403);
 if(!(await consumeRateLimit('talent-evidence-owner:'+staff.user.id,60,3600)).allowed)return fail('RATE_LIMITED',429);
 if(Number(req.headers.get('content-length')||0)>12000)return fail('TALENT_INVALID_INPUT',413);
 const form=await req.formData();
 const field=(key:string)=>String(form.get(key)??'').trim();
 const requestId=field('requestId'),linkId=field('linkId'),action=field('action');
 if(!isUuid(requestId)||!isUuid(linkId)||!['record','share','unshare'].includes(action))return fail('TALENT_INVALID_INPUT');
 const admin=createAdminSupabase();
 const [request,link]=await Promise.all([
  admin.from('talent_employer_requests').select('id,organization_id,position_key,position_title,status').eq('id',requestId).maybeSingle(),
  admin.from('talent_employer_candidate_links').select('id,request_id,candidate_id,consent_status,consented_by,published_at,evidence_sharing_granted_at,evidence_sharing_revoked_at').eq('id',linkId).eq('request_id',requestId).maybeSingle()
 ]);
 if(request.error||link.error)return fail('TALENT_UNAVAILABLE',503);
 if(!request.data||!link.data)return fail('TALENT_NOT_FOUND',404);
 if(!['in_progress','shortlist_ready'].includes(request.data.status))return fail('TALENT_INVALID_TRANSITION',409);
 if(link.data.consent_status!=='accepted'||!link.data.consented_by)return fail('TALENT_CANDIDATE_CONSENT_REQUIRED',409);
 const back=(result:string)=>{
  const url=new URL('/admin/crm/talent',req.url);url.searchParams.set('case',requestId);url.searchParams.set('result',result);
  return NextResponse.redirect(url,303);
 };
 if(action==='share'||action==='unshare'){
  const evidenceId=field('evidenceId');if(!isUuid(evidenceId))return fail('TALENT_INVALID_INPUT');
  if(action==='share'){
   if(!link.data.published_at||!link.data.evidence_sharing_granted_at||link.data.evidence_sharing_revoked_at)
    return fail('TALENT_EVIDENCE_CONSENT_REQUIRED',409);
   const candidate=await admin.from('talent_network_candidates')
     .select('id,status,consents').eq('id',link.data.candidate_id).maybeSingle();
   if(candidate.error)return fail('TALENT_UNAVAILABLE',503);
   if(!candidateShareEligible(candidate.data as Candidate|null))return fail('TALENT_CANDIDATE_CONSENT_REQUIRED',409);
  }
  const updated=await admin.from('talent_employer_case_evidence').update({
    share_approved:action==='share',human_reviewer:staff.user.id,updated_at:new Date().toISOString()
  }).eq('id',evidenceId).eq('link_id',linkId).eq('request_id',requestId)
   .eq('share_approved',action==='unshare').select('id').maybeSingle();
  if(updated.error)return fail('TALENT_UNAVAILABLE',503);
  if(!updated.data)return fail('TALENT_INVALID_TRANSITION',409);
  return back(action==='share'?'evidence_shared':'evidence_unshared');
 }
 const kind=field('kind') as CaseKind,source=field('source') as CaseSource;
 const title=field('title'),summary=field('summary');
 if(!['interview','assessment','roleplay'].includes(kind)||!(source in kindFor)||
  (source!=='manual'&&kindFor[source]!==kind)||title.length<3||title.length>180||
  summary.length<12||summary.length>2400)return fail('TALENT_INVALID_INPUT');
 let sourceId:string|null=null,applicationId:string|null=null;
 if(source!=='manual'){
  sourceId=field('sourceId');applicationId=field('applicationId');
  if(!isUuid(sourceId)||!isUuid(applicationId))return fail('TALENT_INVALID_INPUT');
  const matchedProfile=await admin.from('talent_candidate_profiles').select('candidate_id')
   .eq('organization_id',request.data.organization_id).eq('user_id',link.data.consented_by).maybeSingle();
  if(matchedProfile.error)return fail('TALENT_UNAVAILABLE',503);
  if(!matchedProfile.data)return fail('TALENT_NATIVE_CANDIDATE_UNLINKED',409);
  const application=await admin.from('talent_applications').select('id')
   .eq('id',applicationId).eq('organization_id',request.data.organization_id)
   .eq('candidate_id',matchedProfile.data.candidate_id).maybeSingle();
  if(application.error)return fail('TALENT_UNAVAILABLE',503);
  if(!application.data)return fail('TALENT_NATIVE_APPLICATION_MISMATCH',409);
  // A Talent02 application for a different catalog position cannot be attached to this case.
  const fullApp=await admin.from('talent_applications').select('vacancy_id')
   .eq('id',applicationId).eq('organization_id',request.data.organization_id)
   .eq('candidate_id',matchedProfile.data.candidate_id).maybeSingle();
  if(fullApp.error||!fullApp.data)return fail('TALENT_NATIVE_APPLICATION_MISMATCH',409);
  const vacancy=await admin.from('talent_vacancies').select('title')
   .eq('id',fullApp.data.vacancy_id).eq('organization_id',request.data.organization_id).maybeSingle();
  if(vacancy.error||!vacancy.data)return fail('TALENT_NATIVE_VACANCY_MISMATCH',409);
  const normalize=(s:string)=>s.normalize('NFKC').trim().toLocaleLowerCase('es-MX').replace(/\\s+/g,' ');
  if(normalize(vacancy.data.title)!==normalize(request.data.position_title))
   return fail('TALENT_NATIVE_POSITION_MISMATCH',409);
  // Reuse of previous assessment or simulation evidence requires the purpose-specific Talent Network consent.
  if(source==='talent05'||source==='talent06'){
   const network=await admin.from('talent_network_candidates')
    .select('id,status,consents').eq('id',link.data.candidate_id).maybeSingle();
   if(network.error)return fail('TALENT_UNAVAILABLE',503);
   if(!network.data||!hasConsent(network.data as Candidate,'reuse_assessment'))
    return fail('TALENT_REUSE_ASSESSMENT_CONSENT_REQUIRED',409);
  }
  if(source==='talent05'){
   const rev=await admin.from('talent05_revisions').select('id,run_id,review')
    .eq('id',sourceId).eq('organization_id',request.data.organization_id).maybeSingle();
   if(rev.error)return fail('TALENT_UNAVAILABLE',503);
   if(!rev.data||rev.data.review?.status!=='human_validated')return fail('TALENT_HUMAN_REVIEW_REQUIRED',409);
   const run=await admin.from('talent05_runs').select('id,application_id,rubric_id')
    .eq('id',rev.data.run_id).eq('organization_id',request.data.organization_id).eq('application_id',applicationId).maybeSingle();
   if(run.error)return fail('TALENT_UNAVAILABLE',503);
   if(!run.data)return fail('TALENT_NATIVE_APPLICATION_MISMATCH',409);
   const rubric=await admin.from('talent05_rubrics').select('program').eq('id',run.data.rubric_id)
    .eq('organization_id',request.data.organization_id).maybeSingle();
   if(rubric.error)return fail('TALENT_UNAVAILABLE',503);
   if(rubric.data?.program!==request.data.position_key)return fail('TALENT_RUBRIC_POSITION_MISMATCH',409);
  }else if(source==='talent06'){
   const assessment=await admin.from('talent_assessments').select('id,organization_id,application_id,author_id,notes')
    .eq('id',sourceId).eq('organization_id',request.data.organization_id)
    .eq('application_id',applicationId).maybeSingle();
   if(assessment.error)return fail('TALENT_UNAVAILABLE',503);
   if(!assessment.data)return fail('TALENT_NATIVE_APPLICATION_MISMATCH',409);
   try{simulationCard({organizationId:request.data.organization_id,applicationId},assessment.data);}
   catch{return fail('TALENT_REVIEWED_SIMULATION_REQUIRED',409);}
  }else{
   const interview=await admin.from('talent_interviews').select('id,status')
    .eq('id',sourceId).eq('organization_id',request.data.organization_id)
    .eq('application_id',applicationId).maybeSingle();
   if(interview.error)return fail('TALENT_UNAVAILABLE',503);
   if(interview.data?.status!=='completed')return fail('TALENT_COMPLETED_INTERVIEW_REQUIRED',409);
  }
 }
 const inserted=await admin.from('talent_employer_case_evidence').insert({
  request_id:requestId,link_id:linkId,kind,source,native_application_id:applicationId,
  source_id:sourceId,title,summary,human_reviewer:staff.user.id
 }).select('id').single();
 if(inserted.error)return fail(inserted.error.code==='23505'?'TALENT_EVIDENCE_DUPLICATE':'TALENT_UNAVAILABLE',inserted.error.code==='23505'?409:503);
 return back('evidence_recorded');
}

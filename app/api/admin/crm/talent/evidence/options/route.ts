import {createAdminSupabase} from '../../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../../lib/support-session';
import {isUuid} from '../../../../../../../lib/workspace-sandbox';
import {hasConsent} from '../../../../../../../lib/talent/network/consent.ts';
import {simulationCard} from '../../../../../../../lib/talent/hiring/adapters';
import type {Candidate} from '../../../../../../../lib/talent/network/model.ts';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const fail=(code:string,status=400)=>Response.json({code},{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 if(process.env.TALENT_ENABLED!=='1')return fail('TALENT_DISABLED',404);
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return fail('TALENT_FORBIDDEN',403);
 const url=new URL(req.url),requestId=url.searchParams.get('requestId'),linkId=url.searchParams.get('linkId');
 if(!isUuid(requestId)||!isUuid(linkId))return fail('TALENT_INVALID_INPUT');
 const admin=createAdminSupabase();
 const [caseRow,link]=await Promise.all([
  admin.from('talent_employer_requests').select('id,organization_id,position_key,position_title,status')
   .eq('id',requestId).maybeSingle(),
  admin.from('talent_employer_candidate_links').select('id,consent_status,consented_by,candidate_id')
   .eq('id',linkId).eq('request_id',requestId).maybeSingle()
 ]);
 if(caseRow.error||link.error)return fail('TALENT_UNAVAILABLE',503);
 if(!caseRow.data||!link.data)return fail('TALENT_NOT_FOUND',404);
 const caseInfo=caseRow.data;
 if(!['in_progress','shortlist_ready'].includes(caseInfo.status)||link.data.consent_status!=='accepted'||!link.data.consented_by)
  return fail('TALENT_CANDIDATE_CONSENT_REQUIRED',409);
 const org=caseInfo.organization_id,normalize=(s:string)=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
 const profile=await admin.from('talent_candidate_profiles').select('candidate_id')
  .eq('organization_id',org).eq('user_id',link.data.consented_by).maybeSingle();
 if(profile.error)return fail('TALENT_UNAVAILABLE',503);
 if(!profile.data)return Response.json({options:[],note:'No existe aún un expediente Talent nativo asociado a la cuenta autorizada.'},{headers:{'Cache-Control':'private, no-store'}});
 const applications=await admin.from('talent_applications').select('id,vacancy_id')
  .eq('organization_id',org).eq('candidate_id',profile.data.candidate_id).limit(100);
 if(applications.error)return fail('TALENT_UNAVAILABLE',503);
 const vacancies=[...new Set((applications.data??[]).map(x=>x.vacancy_id))];
 if(!vacancies.length)return Response.json({options:[]},{headers:{'Cache-Control':'private, no-store'}});
 const vac=await admin.from('talent_vacancies').select('id,title').eq('organization_id',org).in('id',vacancies);
 if(vac.error)return fail('TALENT_UNAVAILABLE',503);
 const matches=new Set((vac.data??[]).filter(x=>normalize(x.title)===normalize(caseInfo.position_title)).map(x=>x.id));
 const appIds=(applications.data??[]).filter(a=>matches.has(a.vacancy_id)).map(x=>x.id);
 if(!appIds.length)return Response.json({options:[],note:'No hay una aplicación de la misma posición en Talent.'},{headers:{'Cache-Control':'private, no-store'}});
 const options:{source:'talent05'|'talent06'|'talent_interview';kind:'assessment'|'roleplay'|'interview';sourceId:string;applicationId:string;label:string}[]=[];
 const interviews=await admin.from('talent_interviews').select('id,application_id,status')
  .eq('organization_id',org).in('application_id',appIds).eq('status','completed').limit(150);
 if(interviews.error)return fail('TALENT_UNAVAILABLE',503);
 for(const x of interviews.data??[])options.push({source:'talent_interview',kind:'interview',sourceId:x.id,applicationId:x.application_id,label:'Entrevista completada · '+x.id.slice(0,8)});
 const network=await admin.from('talent_network_candidates').select('id,status,consents')
  .eq('id',link.data.candidate_id).maybeSingle();
 if(network.error)return fail('TALENT_UNAVAILABLE',503);
 if(network.data&&hasConsent(network.data as Candidate,'reuse_assessment')){
  const [runs,assessments]=await Promise.all([
   admin.from('talent05_runs').select('id,application_id,rubric_id')
    .eq('organization_id',org).in('application_id',appIds).limit(200),
   admin.from('talent_assessments').select('id,organization_id,application_id,author_id,notes')
    .eq('organization_id',org).in('application_id',appIds).limit(150)
  ]);
  if(runs.error||assessments.error)return fail('TALENT_UNAVAILABLE',503);
  const rubrics=[...new Set((runs.data??[]).map(x=>x.rubric_id))];
  const checkedRubrics=rubrics.length?await admin.from('talent05_rubrics').select('id,program')
   .eq('organization_id',org).in('id',rubrics):{data:[],error:null};
  if(checkedRubrics.error)return fail('TALENT_UNAVAILABLE',503);
  const validRubric=new Set((checkedRubrics.data??[]).filter(x=>x.program===caseInfo.position_key).map(x=>x.id));
  const validRuns=(runs.data??[]).filter(x=>validRubric.has(x.rubric_id));
  if(validRuns.length){
   const rev=await admin.from('talent05_revisions').select('id,run_id,review')
    .eq('organization_id',org).in('run_id',validRuns.map(x=>x.id)).limit(200);
   if(rev.error)return fail('TALENT_UNAVAILABLE',503);
   const byRun=new Map(validRuns.map(x=>[x.id,x.application_id]));
   for(const x of rev.data??[])if(x.review?.status==='human_validated'&&byRun.has(x.run_id))
    options.push({source:'talent05',kind:'assessment',sourceId:x.id,applicationId:byRun.get(x.run_id)!,
     label:'Talent05 · evaluación validada · '+x.id.slice(0,8)});
  }
  for(const x of assessments.data??[]){
   try{
    simulationCard({organizationId:org,applicationId:x.application_id},x);
    options.push({source:'talent06',kind:'roleplay',sourceId:x.id,applicationId:x.application_id,
     label:'Talent06 · roleplay revisado · '+x.id.slice(0,8)});
   }catch{}
  }
 }
 return Response.json({options,note:options.length?'':'Sin evidencias nativas revisadas disponibles.'},
  {headers:{'Cache-Control':'private, no-store'}});
}

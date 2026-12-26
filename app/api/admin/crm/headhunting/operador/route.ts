import 'server-only';
import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {candidateShareEligible} from '../../../../../../lib/talent/employer-shortlists';
import type {Candidate} from '../../../../../../lib/talent/network/model.ts';

export const runtime='nodejs';
const bad=(code:string,status=400)=>Response.json({code},{status,headers:{'Cache-Control':'private, no-store'}});
const enumValue=(value:string,options:string[])=>options.includes(value);
const lines=(input:string)=>[...new Set(input.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];
const exactCents=(input:string):number|null|'invalid'=>{
 if(!input)return null;
 if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(input))return 'invalid';
 const money=Math.round(Number(input)*100);
 return Number.isSafeInteger(money)?money:'invalid';
};
const formatValidDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&
 !Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;

export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return bad('TALENT_FORBIDDEN',403);
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return bad('TALENT_FORBIDDEN',403);
 if(!(await consumeRateLimit('harkat-15-owner:'+staff.user.id,55,3600)).allowed)return bad('RATE_LIMITED',429);
 if(Number(req.headers.get('content-length')||0)>25000)return bad('TALENT_INVALID_INPUT',413);
 const payload=await req.formData();
 const read=(key:string)=>String(payload.get(key)??'').trim();
 const action=read('action'),requestId=read('requestId');
 if(!isUuid(requestId)||!enumValue(action,['brief','scorecard','posthire']))return bad('TALENT_INVALID_INPUT');
 const db=createAdminSupabase(),actor=staff.user.id;
 const request=await db.from('talent_employer_requests').select('id,status,position_title')
  .eq('id',requestId).maybeSingle();
 if(request.error)return bad('TALENT_UNAVAILABLE',503);
 if(!request.data)return bad('TALENT_NOT_FOUND',404);
 const closed=['completed','canceled','rejected'].includes(request.data.status);
 const back=(result:string)=>{
  const target=new URL('/admin/crm/headhunting/operador',req.url);
  target.searchParams.set('case',requestId);
  target.searchParams.set('result',result);
  return NextResponse.redirect(target,303);
 };
 if(action==='brief'){
  if(closed)return bad('TALENT_INVALID_TRANSITION',409);
  const minimum=exactCents(read('budgetMin')),maximum=exactCents(read('budgetMax'));
  const currency=read('currency'),workMode=read('workMode'),seniority=read('seniority'),
   urgency=read('urgency'),location=read('location'),decisionMaker=read('decisionMaker'),
   windows=read('interviewWindows'),notes=read('questionsAndNotes');
  const must=lines(read('mustHave')),nice=lines(read('niceToHave'));
  if(minimum==='invalid'||maximum==='invalid'||(minimum!==null&&maximum!==null&&minimum>maximum)||
     !enumValue(currency,['MXN','USD'])||!enumValue(workMode,['onsite','hybrid','remote','unspecified'])||
     !enumValue(seniority,['junior','mid','senior','lead','unspecified'])||
     !enumValue(urgency,['urgent','thirty_days','sixty_days','flexible'])||
     location.length>180||decisionMaker.length>180||windows.length>1200||
     notes.length<20||notes.length>5000||must.length>20||nice.length>20||
     [...must,...nice].some(x=>x.length>160))return bad('TALENT_INVALID_INPUT');
  const previous=await db.from('talent_employer_case_brief_revisions').select('revision')
   .eq('request_id',requestId).order('revision',{ascending:false}).limit(1);
  if(previous.error)return bad('TALENT_UNAVAILABLE',503);
  const version=(previous.data?.[0]?.revision??0)+1;
  const saved=await db.from('talent_employer_case_brief_revisions').insert({
   request_id:requestId,revision:version,budget_min_cents:minimum,budget_max_cents:maximum,
   currency,work_mode:workMode,seniority,location_text:location,urgency,
   decision_maker_role:decisionMaker,must_have:must,nice_to_have:nice,
   interview_windows:windows,questions_and_notes:notes,created_by:actor
  }).select('id').single();
  if(saved.error)return bad(saved.error.code==='23505'?'TALENT_BRIEF_CONCURRENT_UPDATE':'TALENT_UNAVAILABLE',saved.error.code==='23505'?409:503);
  return back('brief_saved');
 }
 if(action==='scorecard'){
  const sessionId=read('sessionId'),synthesis=read('synthesis'),limitations=read('limitations');
  if(!isUuid(sessionId)||synthesis.length<20||synthesis.length>3000||
     limitations.length<10||limitations.length>2000)return bad('TALENT_INVALID_INPUT');
  const session=await db.from('talent_employer_case_sessions')
   .select('id,request_id,link_id,status').eq('id',sessionId).eq('request_id',requestId).maybeSingle();
  if(session.error)return bad('TALENT_UNAVAILABLE',503);
  if(!session.data)return bad('TALENT_NOT_FOUND',404);
  if(!['in_progress','completed'].includes(session.data.status))return bad('TALENT_INVALID_TRANSITION',409);
  const link=await db.from('talent_employer_candidate_links')
   .select('id,consent_status,candidate_id,revoked_at').eq('request_id',requestId).eq('id',session.data.link_id).maybeSingle();
  if(link.error)return bad('TALENT_UNAVAILABLE',503);
  if(!link.data||link.data.consent_status!=='accepted'||link.data.revoked_at)return bad('TALENT_CONSENT_REQUIRED',409);
  const candidate=await db.from('talent_network_candidates')
   .select('id,status,consents,source,source_id').eq('id',link.data.candidate_id).maybeSingle();
  if(candidate.error)return bad('TALENT_UNAVAILABLE',503);
  if(!candidateShareEligible(candidate.data as Candidate|null))return bad('TALENT_CONSENT_WITHDRAWN',409);
  const criteria:{name:string;rating:number;evidence:string}[]=[];
  for(let i=1;i<=6;i++){
   const name=read('criterion'+i),rating=read('rating'+i),evidence=read('evidence'+i);
   if(!name&&!rating&&!evidence)continue;
   const n=Number(rating);
   if(name.length<3||name.length>160||!Number.isInteger(n)||n<1||n>5||evidence.length<10||evidence.length>1200)
    return bad('TALENT_SCORECARD_CRITERIA_INVALID');
   criteria.push({name,rating:n,evidence});
  }
  if(!criteria.length||new Set(criteria.map(x=>x.name.toLocaleLowerCase('es'))).size!==criteria.length)
   return bad('TALENT_SCORECARD_CRITERIA_INVALID');
  const previous=await db.from('talent_employer_session_scorecards').select('version').eq('session_id',sessionId)
   .order('version',{ascending:false}).limit(1);
  if(previous.error)return bad('TALENT_UNAVAILABLE',503);
  const version=(previous.data?.[0]?.version??0)+1;
  const saved=await db.from('talent_employer_session_scorecards').insert({
   request_id:requestId,session_id:sessionId,version,criteria,synthesis,limitations,reviewed_by:actor
  }).select('id').single();
  if(saved.error)return bad(saved.error.code==='23505'?'TALENT_SCORECARD_CONCURRENT_UPDATE':'TALENT_UNAVAILABLE',
   saved.error.code==='23505'?409:503);
  return back('scorecard_saved');
 }
 const hireId=read('hireId'),checkpoint=Number(read('checkpoint')),observedOn=read('observedOn'),
  outcome=read('outcome'),notes=read('observations'),next=read('nextAction');
 if(!isUuid(hireId)||![30,60,90].includes(checkpoint)||!formatValidDate(observedOn)||
    observedOn>new Date().toISOString().slice(0,10)||
    !enumValue(outcome,['on_track','attention','exited','unknown'])||
    notes.length<20||notes.length>3000||next.length>500)return bad('TALENT_INVALID_INPUT');
 const hire=await db.from('talent_employer_hires').select('id,request_id,start_date,status')
  .eq('id',hireId).eq('request_id',requestId).maybeSingle();
 if(hire.error)return bad('TALENT_UNAVAILABLE',503);
 if(!hire.data||!formatValidDate(hire.data.start_date))return bad('TALENT_NOT_FOUND',404);
 const due=Date.parse(hire.data.start_date+'T00:00:00Z')+checkpoint*86400000;
 if(Date.parse(observedOn+'T00:00:00Z')<due)return bad('TALENT_POSTHIRE_CHECKPOINT_NOT_DUE',409);
 const previous=await db.from('talent_employer_posthire_reviews').select('revision').eq('hire_id',hireId)
  .eq('checkpoint',checkpoint).order('revision',{ascending:false}).limit(1);
 if(previous.error)return bad('TALENT_UNAVAILABLE',503);
 const version=(previous.data?.[0]?.revision??0)+1;
 const saved=await db.from('talent_employer_posthire_reviews').insert({
  request_id:requestId,hire_id:hireId,checkpoint,revision:version,observed_on:observedOn,
  outcome,observations:notes,next_action:next,reviewed_by:actor
 }).select('id').single();
 if(saved.error)return bad(saved.error.code==='23505'?'TALENT_POSTHIRE_CONCURRENT_UPDATE':'TALENT_UNAVAILABLE',
  saved.error.code==='23505'?409:503);
 return back('posthire_saved');
}

import {createHash,randomUUID} from 'node:crypto';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {candidateShareEligible} from '../../../../../../lib/talent/employer-shortlists';
import {officialTemplate,validateReview,report} from '../../../../../../lib/talent/assessment/domain.ts';
import {CASES,caseKey} from '../../../../../../lib/talent/simulations/catalog.ts';
import {startSimulation,decideSimulation,simulationView,reviewedReport,type Simulation} from '../../../../../../lib/talent/simulations/adapter.ts';
import type {Candidate} from '../../../../../../lib/talent/network/model.ts';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const head={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:head});
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
type Body={action?:string;requestId?:string;sessionId?:string;review?:unknown;
 command?:unknown;expectedRevision?:number;rationale?:string};
const safe=(value:unknown)=>typeof value==='string'&&value.length<=600?value:'';
async function scope(requestId:string,sessionId:string){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return {error:'TALENT_FORBIDDEN',status:403} as const;
 if(process.env.TALENT_ENABLED!=='1')return {error:'TALENT_DISABLED',status:404} as const;
 if(!isUuid(requestId)||!isUuid(sessionId))return {error:'TALENT_INVALID_INPUT',status:400} as const;
 const admin=createAdminSupabase();
 const [req,session]=await Promise.all([
  admin.from('talent_employer_requests').select('id,organization_id,position_key,position_title,status').eq('id',requestId).maybeSingle(),
  admin.from('talent_employer_case_sessions')
    .select('id,request_id,link_id,kind,status,native_engine,native_revision,native_progress,native_digest')
    .eq('id',sessionId).eq('request_id',requestId).maybeSingle()
 ]);
 if(req.error||session.error)return {error:'TALENT_UNAVAILABLE',status:503} as const;
 if(!req.data||!session.data)return {error:'TALENT_NOT_FOUND',status:404} as const;
 const link=await admin.from('talent_employer_candidate_links')
  .select('id,candidate_id,consent_status,revoked_at,published_at')
  .eq('id',session.data.link_id).eq('request_id',requestId).maybeSingle();
 if(link.error)return {error:'TALENT_UNAVAILABLE',status:503} as const;
 if(!link.data||link.data.consent_status!=='accepted'||link.data.revoked_at||!link.data.published_at)
  return {error:'TALENT_CANDIDATE_CONSENT_REQUIRED',status:409} as const;
 const c=await admin.from('talent_network_candidates').select('id,status,consents').eq('id',link.data.candidate_id).maybeSingle();
 if(c.error)return {error:'TALENT_UNAVAILABLE',status:503} as const;
 if(!candidateShareEligible(c.data as Candidate|null))return {error:'TALENT_CANDIDATE_CONSENT_REQUIRED',status:409} as const;
 return {admin,actor:staff.user.id,request:req.data,session:session.data};
}
export async function GET(req:Request){
 const u=new URL(req.url),requestId=u.searchParams.get('requestId')??'',sessionId=u.searchParams.get('sessionId')??'';
 const ctx=await scope(requestId,sessionId);
 if('error' in ctx)return reply({code:ctx.error},ctx.status);
 if(ctx.session.status!=='in_progress')return reply({code:'TALENT_NATIVE_SESSION_INACTIVE'},409);
 if(ctx.session.kind==='assessment'){
  try{
   const rubric=officialTemplate(ctx.request.position_key);
   return reply({kind:'assessment',rubric:{title:rubric.title,version:rubric.version,
    criteria:rubric.criteria.map(c=>({id:c.id,title:c.title,question:c.question,observable:c.observable,
     anchors:c.anchors,weight:c.weight}))},revision:ctx.session.native_revision});
  }catch{return reply({code:'TALENT_NATIVE_RUBRIC_UNAVAILABLE'},409);}
 }
 if(ctx.session.kind==='roleplay'){
  if(!Object.hasOwn(CASES,ctx.request.position_key))return reply({code:'TALENT_NATIVE_CASE_UNAVAILABLE'},409);
  try{
   const sim=ctx.session.native_progress as Simulation|null;
   return reply({kind:'roleplay',ready:!!sim,view:sim?simulationView(sim):null,
    revision:ctx.session.native_revision,caseName:CASES[caseKey(ctx.request.position_key)].title});
  }catch{return reply({code:'TALENT_NATIVE_SESSION_INCOMPATIBLE'},409);}
 }
 return reply({code:'TALENT_NATIVE_KIND_UNSUPPORTED'},409);
}
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req)||!req.headers.get('content-type')?.startsWith('application/json'))
  return reply({code:'TALENT_FORBIDDEN'},403);
 const raw=await req.text();if(raw.length>200000)return reply({code:'TALENT_INVALID_INPUT'},413);
 let data:Body;try{data=JSON.parse(raw);}catch{return reply({code:'TALENT_INVALID_INPUT'},400);}
 if(!data||typeof data!=='object'||Array.isArray(data)||!isUuid(data.requestId)||!isUuid(data.sessionId))
  return reply({code:'TALENT_INVALID_INPUT'},400);
 if(!['assessment_finish','simulation_start','simulation_decide','simulation_finish'].includes(String(data.action)))
  return reply({code:'TALENT_INVALID_INPUT'},400);
 const ctx=await scope(data.requestId,data.sessionId);
 if('error' in ctx)return reply({code:ctx.error},ctx.status);
 if(!(await consumeRateLimit('talent-native-case:'+ctx.actor,120,3600)).allowed)return reply({code:'RATE_LIMITED'},429);
 if(!['approved','in_progress','shortlist_ready'].includes(ctx.request.status)||
    ctx.session.status!=='in_progress'||ctx.session.native_engine)
  return reply({code:'TALENT_NATIVE_SESSION_INACTIVE'},409);
 if(!Number.isSafeInteger(data.expectedRevision)||data.expectedRevision!==ctx.session.native_revision)
  return reply({code:'TALENT_VERSION_CONFLICT'},409);
 const {admin,session,request,actor}=ctx;
 try{
  if(data.action==='assessment_finish'){
   if(session.kind!=='assessment'||session.native_progress)return reply({code:'TALENT_INVALID_TRANSITION'},409);
   const rubric=officialTemplate(request.position_key);
   const review=validateReview(rubric,data.review);
   if(review.status!=='human_validated')return reply({code:'TALENT_HUMAN_REVIEW_REQUIRED'},409);
   const result=report(rubric,review);
   if(result.coverage!==1||result.score==null)return reply({code:'TALENT_HUMAN_REVIEW_INCOMPLETE'},409);
   const score=Math.round((result.score-1)*100/3);
   const summary=('Talent05 · '+rubric.title+'. Evaluación humana con rúbrica '+rubric.version+
    '; cobertura '+Math.round(result.coverage*100)+'%; resultado '+score+'/100. Fortalezas: '+
    (result.strengths.join(', ')||'sin criterios superiores')+
    '. Aspectos por mejorar: '+(result.gaps.join(', ')||'no registrados')+
    '. Recomendación del evaluador: '+review.recommendation).slice(0,2400);
   const payload={schema:'talent-employer-case-native.v1',engine:'talent05',
    program:rubric.program,rubricVersion:rubric.version,sourceDigest:rubric.sourceDigest,
    review,report:result,reviewedBy:actor,reviewedAt:new Date().toISOString()};
   const encoded=JSON.stringify(payload);
   if(encoded.length>200000)return reply({code:'TALENT_NATIVE_RESULT_TOO_LARGE'},413);
   const saved=await admin.rpc('talent_employer_finish_native_session',{
    p_session:session.id,p_actor:actor,p_score:score,p_summary:summary,
    p_notes:'Evaluación Talent05; respuestas originales solo en expediente privado.',
    p_engine:'talent05',p_payload:payload,p_digest:digest(encoded)
   });
   if(saved.error)return reply({code:'TALENT_NATIVE_FINALIZE_FAILED'},409);
   return reply({completed:true,engine:'talent05',evidenceId:saved.data,score});
  }
  if(session.kind!=='roleplay')return reply({code:'TALENT_INVALID_TRANSITION'},409);
  if(!Object.hasOwn(CASES,request.position_key))return reply({code:'TALENT_NATIVE_CASE_UNAVAILABLE'},409);
  const current=session.native_progress as Simulation|null;
  if(data.action==='simulation_start'){
   if(current)return reply({code:'TALENT_NATIVE_ALREADY_STARTED'},409);
   const next=startSimulation(caseKey(request.position_key),randomUUID());
   const updated=await admin.from('talent_employer_case_sessions')
    .update({native_progress:next,native_revision:session.native_revision+1,updated_at:new Date().toISOString()})
    .eq('id',session.id).eq('status','in_progress').eq('native_revision',session.native_revision)
    .is('native_progress',null).select('id').maybeSingle();
   if(updated.error||!updated.data)return reply({code:'TALENT_VERSION_CONFLICT'},409);
   return reply({revision:session.native_revision+1,view:simulationView(next)});
  }
  if(!current||current.case!==request.position_key)return reply({code:'TALENT_NATIVE_NOT_STARTED'},409);
  if(data.action==='simulation_decide'){
   const cmd=data.command as Record<string,unknown>|undefined;
   if(!cmd||typeof cmd!=='object'||Array.isArray(cmd)||
      !isUuid(cmd.requestId)||typeof cmd.node!=='string'||typeof cmd.choice!=='string'||
      typeof cmd.reason!=='string'||cmd.reason.length<3||cmd.reason.length>300||
      !Number.isInteger(cmd.confidence)||Number(cmd.confidence)<0||Number(cmd.confidence)>100||
      !['guided','independent'].includes(String(cmd.assistance)))return reply({code:'TALENT_INVALID_INPUT'},400);
   const next=decideSimulation(current,{requestId:cmd.requestId,node:cmd.node,choice:cmd.choice,
    reason:cmd.reason,confidence:Number(cmd.confidence),assistance:cmd.assistance as 'guided'|'independent'});
   const updated=await admin.from('talent_employer_case_sessions')
    .update({native_progress:next,native_revision:session.native_revision+1,updated_at:new Date().toISOString()})
    .eq('id',session.id).eq('status','in_progress').eq('native_revision',session.native_revision)
    .select('id').maybeSingle();
   if(updated.error||!updated.data)return reply({code:'TALENT_VERSION_CONFLICT'},409);
   return reply({revision:session.native_revision+1,view:simulationView(next)});
  }
  if(!simulationView(current).finished)return reply({code:'TALENT_NATIVE_INCOMPLETE'},409);
  const rationale=safe(data.rationale).trim();
  if(rationale.length<10)return reply({code:'TALENT_REVIEW_REQUIRED'},400);
  const review={reviewerId:actor,rationale,adjustments:{}};
  const result=reviewedReport(current,review);
  const summary=('Talent06 · simulación sintética '+String(request.position_title)+
   '. Resultado de decisiones ficticias: '+result.score+'/100; revisión humana: '+
   rationale+'. No constituye predicción de desempeño ni decisión automática de contratación.').slice(0,2400);
  const payload={schema:'talent-employer-case-native.v1',engine:'talent06',
   simulation:current,review,report:result,reviewedAt:new Date().toISOString()};
  const encoded=JSON.stringify(payload);
  if(encoded.length>200000)return reply({code:'TALENT_NATIVE_RESULT_TOO_LARGE'},413);
  const saved=await admin.rpc('talent_employer_finish_native_session',{
   p_session:session.id,p_actor:actor,p_score:result.score,p_summary:summary,
   p_notes:'Roleplay simulado revisado por Garciloga; resultados de ficción no predictivos.',
   p_engine:'talent06',p_payload:payload,p_digest:digest(encoded)
  });
  if(saved.error)return reply({code:'TALENT_NATIVE_FINALIZE_FAILED'},409);
  return reply({completed:true,engine:'talent06',evidenceId:saved.data,score:result.score});
 }catch{return reply({code:'TALENT_NATIVE_INVALID_REVIEW_OR_SIMULATION'},400);}
}

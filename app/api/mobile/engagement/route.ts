import {positionState} from '../../../../lib/position-server';
import {positionProgram} from '../../../../lib/position-curriculum';
import {hasCustomerSuccessCourse} from '../../../../lib/customer-success-course';
import {createAdminSupabase} from '../../../../lib/admin';
import {mobileJson,reply} from '../../../../lib/mobile-api';
import {downloadableLessons,OFFLINE_TTL,offlineSubmission,submissionConflict} from '../../../../lib/android-engagement';
import {roleTrainingEnabled,roleTrainingSession} from '../../../../lib/role-training-server';
export const dynamic='force-dynamic';

async function snapshot(locale:'es'|'en'){
 const state=await positionState(null);if(!state)return null;
 const program=positionProgram(state.position);if(!program)return null;
 const revisions=Object.fromEntries(state.submissions.filter(s=>s.key).map(s=>[s.key!,s.id]));
 const lessons=downloadableLessons(program,{...state.progress[program.key],completed:state.completed,attempted:new Set(),pendingReview:new Set(),entitled:hasCustomerSuccessCourse(state.session.profile)},locale,revisions);
 // Individual saved position only. Corporate content requires a separate retention policy.
 return {state,program,lessons};
}
export async function GET(req:Request){
 try{
  if(!roleTrainingEnabled())return reply({error:'NOT_AVAILABLE'},404);
  if(!await roleTrainingSession())return reply({error:'UNAUTHENTICATED'},401);
  const locale=new URL(req.url).searchParams.get('lang')==='en'?'en':'es';
  const data=await snapshot(locale);if(!data)return reply({error:'NOT_AVAILABLE'},404);
  return reply({accountId:data.state.session.user.id,position:data.program.key,locale,downloadedAt:Date.now(),expiresAt:Date.now()+OFFLINE_TTL,lessons:data.lessons});
 }catch{return reply({error:'UNAVAILABLE'},503);}
}
export async function POST(req:Request){
 const r=await mobileJson(req,'android-engagement',40,30000);if('error' in r)return r.error;
 const input=offlineSubmission(r.body);if(!input)return reply({error:'INVALID_REQUEST'},400);
 if(input.accountId!==r.session.user.id)return reply({error:'ACCOUNT_CHANGED'},403);
 try{
  const data=await snapshot('es');if(!data)return reply({error:'NOT_AVAILABLE'},404);
  const prior=data.state.submissions.find(s=>s.id===input.requestId);
  const lesson=data.lessons.find(l=>l.key===input.item);
  if(!lesson)return reply({error:'ACCESS_CHANGED'},409);
  const conflict=submissionConflict(input,lesson,data.program.key,prior?{...prior,key:prior.key??''}:undefined);
  if(conflict)return reply({error:conflict},409);
  if(input.answers.length!==lesson.questions.length||input.answers.some((v,i)=>v>=lesson.questions[i].options.length))return reply({error:'INVALID_ANSWERS'},400);
  // Reuse the existing idempotent, server-graded submission RPC; never accept an offline grade.
  const {data:result,error}=await createAdminSupabase().rpc('submit_position_practice',{p_actor:r.session.user.id,p_activity_key:input.item,p_request:input.requestId,p_org:null,p_draft:input.draft,p_answers:input.answers,p_assistance:'guided'});
  if(error)return reply({error:'ACCESS_OR_PROGRESS_CHANGED'},409);
  return reply({status:'synced',result,requestId:input.requestId});
 }catch{return reply({error:'UNAVAILABLE'},503);}
}

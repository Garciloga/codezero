import {createAdminSupabase} from '../../../../lib/admin';
import {mobileJson,reply} from '../../../../lib/mobile-api';
import {offlineSubmission,offlineCourseRead,submissionConflict} from '../../../../lib/android-engagement';
import {workspaceUser} from '../../../../lib/workspace-server';
import {mobileToolboxPaused} from '../../../../lib/mobile-release';
import {engagementBundle,positionDownload} from '../../../../lib/android-engagement-server';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 try{
  if(mobileToolboxPaused())return reply({error:'NOT_AVAILABLE'},404);
  const session=await workspaceUser();if(!session)return reply({error:'UNAUTHENTICATED'},401);
  const locale=new URL(req.url).searchParams.get('lang')==='en'?'en':'es';
  const account=await session.supabase.rpc('mobile_study_snapshot');if(account.error)return reply({error:'ACCOUNT_STATE_UNAVAILABLE'},503);
  return reply({...await engagementBundle(session,locale),account:account.data});
 }catch{return reply({error:'UNAVAILABLE'},503);}
}
export async function POST(req:Request){
 if(mobileToolboxPaused())return reply({error:'NOT_AVAILABLE'},404);
 const r=await mobileJson(req,'android-engagement',40,30000);if('error' in r)return r.error;
 if(!r.body||typeof r.body!=='object'||Array.isArray(r.body))return reply({error:'INVALID_REQUEST'},400);
 if(r.body.kind==='course'){
  const read=offlineCourseRead(r.body);if(!read)return reply({error:'INVALID_REQUEST'},400);
  if(read.accountId!==r.session.user.id)return reply({error:'ACCOUNT_CHANGED'},403);
  const session=await workspaceUser();if(!session)return reply({error:'UNAUTHENTICATED'},401);
  try{
   const bundle=await engagementBundle(session,'es');
   const lesson=bundle.lessons.find(l=>l.key===read.item&&l.organizationId===read.organizationId&&l.contentRevision===read.contentRevision);
   if(!lesson)return reply({error:'ACCESS_OR_CONTENT_CHANGED'},409);
   const saved=await createAdminSupabase().rpc('mark_course_lesson_read',{p_actor:r.session.user.id,p_version:read.versionId,p_module:read.module,p_lesson:read.lessonIndex});
   return saved.error?reply({error:'ACCESS_OR_CONTENT_CHANGED'},409):reply({status:'synced',requestId:read.requestId});
  }catch{return reply({error:'UNAVAILABLE'},503);}
 }
 const input=offlineSubmission(r.body);if(!input)return reply({error:'INVALID_REQUEST'},400);
 if(input.accountId!==r.session.user.id)return reply({error:'ACCOUNT_CHANGED'},403);
 try{
  const org=input.organizationId??null;
  const data=await positionDownload('es',org);if(!data)return reply({error:'ACCESS_CHANGED'},409);
  const prior=data.state.submissions.find(s=>s.id===input.requestId);
  const lesson=data.lessons.find(l=>l.key===input.item);if(!lesson)return reply({error:'ACCESS_CHANGED'},409);
  const conflict=submissionConflict(input,lesson,data.program.key,prior?{...prior,key:prior.key??''}:undefined);
  if(conflict)return reply({error:conflict},409);
  if(input.answers.length!==lesson.questions.length||input.answers.some((v,i)=>v>=lesson.questions[i].options.length))return reply({error:'INVALID_ANSWERS'},400);
  const {data:result,error}=await createAdminSupabase().rpc('submit_position_practice',{p_actor:r.session.user.id,p_activity_key:input.item,p_request:input.requestId,p_org:org,p_draft:input.draft,p_answers:input.answers,p_assistance:'guided'});
  if(error)return reply({error:'ACCESS_OR_PROGRESS_CHANGED'},409);
  return reply({status:'synced',result,requestId:input.requestId});
 }catch{return reply({error:'UNAVAILABLE'},503);}
}

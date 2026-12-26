import {editorialSession} from '../../../../../lib/course-editorial-access';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {ACTION_PERMISSION,courseHash,isCourseAction,isCourseState,modulesFromForm,parseCourseContent} from '../../../../../lib/course-editorial';

import {prerequisitesFromForm} from '../../../../../lib/course-prerequisites';

const KNOWN=['FORBIDDEN','NOT_FOUND','STALE_STATE','STALE_CONTENT','INVALID_TRANSITION','FOUR_EYES','NOTE_REQUIRED','LOCKED_FOR_REVIEW','REOPEN_REQUIRED'];
const code=(e:{message?:string}|null)=>KNOWN.find(k=>e?.message?.includes(k))??'SAVE_FAILED';

/** AC-07: create courses, save drafts and move versions through review. Every write is audited in SQL. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const form=await boundedForm(req,300000).catch(()=>null);if(!form)return Response.json({error:'INVALID_FORM'},{status:400});
 const action=String(form.get('action')??'');
 const needed=action==='create'||action==='save'?'academic.edit':isCourseAction(action)?ACTION_PERMISSION[action]:null;
 if(!needed)return Response.json({error:'UNKNOWN_ACTION'},{status:400});
 const s=await editorialSession(needed);if(!s)return Response.json({error:'FORBIDDEN'},{status:403});
 const rate=await consumeRateLimit('course-editorial:'+s.user.id,120,3600);if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const back=(path:string,params:Record<string,string>)=>{const u=new URL(path,req.url);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);return Response.redirect(u,303);};

 if(action==='create'){
  const slug=String(form.get('slug')??'').trim();
  if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)||slug.length<3||slug.length>60)return back('/internal/academic/courses',{error:'INVALID_SLUG'});
  const {data,error}=await s.admin.from('course_drafts').insert({slug,created_by:s.user.id}).select('id').single();
  if(error||!data)return back('/internal/academic/courses',{error:error?.code==='23505'?'SLUG_TAKEN':'SAVE_FAILED'});
  return back('/internal/academic/courses/'+data.id,{created:'1'});
 }
 const course=String(form.get('course_id')??'');if(!isUuid(course))return Response.json({error:'INVALID_COURSE'},{status:400});
 const page='/internal/academic/courses/'+course;
 if(action==='save'){
  const content=parseCourseContent({title:form.get('title'),summary:form.get('summary'),audience:form.get('audience'),prerequisites:prerequisitesFromForm(form.get('prerequisites')??''),
   modules:modulesFromForm(form.getAll('module_title').map(String),form.getAll('module_body').map(String))});
  if(!content)return back(page,{error:'INVALID_CONTENT'});
  // Fail closed if the database guard has not been migrated yet.
  if(content.prerequisites?.length){
   const validation=await s.admin.rpc('valid_course_prerequisites',{p_content:content});
   if(validation.error||validation.data!==true)return back(page,{error:'SAVE_FAILED'});
  }
  const {error}=await s.admin.rpc('course_editorial_save',{p_actor:s.user.id,p_course:course,p_content:content,p_hash:courseHash(content),p_expected_hash:String(form.get('expected_hash')??'')});
  return error?back(page,{error:code(error)}):back(page,{saved:'1'});
 }
 const version=String(form.get('version_id')??''),expected=String(form.get('expected')??'');
 if(!isUuid(version)||!isCourseState(expected)||!isCourseAction(action))return Response.json({error:'INVALID_TRANSITION'},{status:400});
 const note=String(form.get('note')??'').slice(0,4000);
 const {error}=await s.admin.rpc('course_editorial_transition',{p_actor:s.user.id,p_version:version,p_action:action,p_expected:expected,p_note:note});
 return error?back(page,{error:code(error)}):back(page,{done:action});
}

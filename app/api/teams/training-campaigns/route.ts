import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {courseAssignmentsEnabled} from '../../../../lib/course-assignments';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {scheduleUTC,validCampaignTargets} from '../../../../lib/growth-suite/campaign-schedule';
import {courseAssignmentContext} from '../../../../lib/course-assignments-server';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
export async function POST(req:Request){
 if(!growthAdvancedEnabled()||!courseAssignmentsEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const s=await workspaceUser();if(!s)return new Response(null,{status:401});
 const limited=await consumeRateLimit('training-campaigns:'+s.user.id,15,600);if(!limited.allowed)return new Response(null,{status:429});
 const f=await boundedForm(req,16000).catch(()=>null);if(!f)return new Response(null,{status:400});
 const org=String(f.get('organization_id')??''),action=String(f.get('action')??'');
 if(!isUuid(org))return new Response(null,{status:400});
 const c=await courseAssignmentContext(org);if(!c||c.user.id!==s.user.id)return new Response(null,{status:403});
 const url=new URL('/teams/'+org+'/training-campaigns',req.url),admin=createAdminSupabase();
 const done=(ok:boolean)=>{url.searchParams.set(ok?'done':'error',ok?'saved':'SAVE_FAILED');return Response.redirect(url,303)};
 if(action==='create'){
  const courseId=String(f.get('course_id')??''),title=String(f.get('title')??'').trim();
  const starts=scheduleUTC(String(f.get('starts_at')??'')),due=scheduleUTC(String(f.get('due_at')??''));
  const targets=validCampaignTargets(f.getAll('target').map(String),c.people.map(p=>p.user_id));
  if(!isUuid(courseId)||!c.courses.some(x=>x.id===courseId)||!targets||!starts||!due||Date.parse(due)<=Date.parse(starts)||
   title.length<5||title.length>120)return new Response(null,{status:400});
  // Only remind actual active assignments; campaigns cannot advertise a course never assigned.
  const assigned=await admin.from('organization_course_assignments').select('user_id').eq('organization_id',org)
   .eq('course_id',courseId).is('revoked_at',null).in('user_id',targets);
  const active=new Set((assigned.data??[]).map(x=>x.user_id));
  if(assigned.error||targets.some(x=>!active.has(x)))return new Response(null,{status:400});
  const r=await admin.from('suite_training_campaigns').insert({organization_id:org,created_by:s.user.id,
   course_id:courseId,title,recipient_ids:targets,starts_at:starts,due_at:due,state:'scheduled'});
  return done(!r.error);
 }
 if(action==='reschedule'){
  const id=String(f.get('campaign_id')??''),version=String(f.get('updated_at')??'');
  const starts=scheduleUTC(String(f.get('starts_at')??''));
  const due=scheduleUTC(String(f.get('due_at')??''));
  if(!isUuid(id)||!starts||!due||Date.parse(due)<=Date.parse(starts)||
   !version||version.length>48||!Number.isFinite(Date.parse(version)))
   return new Response(null,{status:400});
  // Optimistic concurrency and owner+tenant scope: never change a sent campaign.
  const now=new Date().toISOString();
  const res=await admin.from('suite_training_campaigns')
   .update({starts_at:starts,due_at:due,updated_at:now})
   .eq('id',id).eq('organization_id',org).eq('created_by',s.user.id)
   .eq('state','scheduled').gt('starts_at',now).eq('updated_at',version)
   .select('id').maybeSingle();
  return done(!res.error&&Boolean(res.data));
 }
 if(action==='cancel'){
  const id=String(f.get('campaign_id')??'');if(!isUuid(id))return new Response(null,{status:400});
  const r=await admin.from('suite_training_campaigns').update({state:'cancelled',updated_at:new Date().toISOString()})
   .eq('id',id).eq('organization_id',org).eq('created_by',s.user.id).eq('state','scheduled').select('id').maybeSingle();
  return done(!r.error&&Boolean(r.data));
 }
 return new Response(null,{status:400});
}

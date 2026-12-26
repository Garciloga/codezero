import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {projectTransition,validProjectDraft,type CorporateProject} from '../../../../lib/growth-suite/corporate-projects';
import {trainingPlanContext} from '../../../../lib/training-plans-server';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
export async function POST(req:Request){
 if(!growthAdvancedEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const s=await workspaceUser();if(!s)return new Response(null,{status:401});
 const rate=await consumeRateLimit('enterprise-projects:'+s.user.id,25,600);if(!rate.allowed)return new Response(null,{status:429});
 const f=await boundedForm(req,16000).catch(()=>null);if(!f)return new Response(null,{status:400});
 const org=String(f.get('organization_id')??''),action=String(f.get('action')??'');
 if(!isUuid(org))return new Response(null,{status:400});
 const back=new URL('/teams/'+org+'/enterprise-projects',req.url);
 const done=(ok:boolean)=>{back.searchParams.set(ok?'done':'error',ok?'saved':'SAVE_FAILED');return Response.redirect(back,303)};
 const actor=s.user.id,admin=createAdminSupabase();
 const mine=await s.supabase.from('organization_memberships').select('active').eq('organization_id',org).eq('user_id',actor).eq('active',true).maybeSingle();
 if(!mine.data||mine.error)return new Response(null,{status:403});
 if(action==='create'){
  const target=String(f.get('target')??''),title=String(f.get('title')??'').trim(),
   brief=String(f.get('brief')??'').trim(),due=String(f.get('due')??'');
  if(!isUuid(target)||target===actor||!validProjectDraft(title,brief,due))return new Response(null,{status:400});
  const c=await trainingPlanContext(org);
  if(!c||c.user.id!==actor||!c.people.some(p=>p.user_id===target))return new Response(null,{status:403});
  const r=await admin.from('suite_enterprise_projects').insert({organization_id:org,assigned_by:actor,
   assigned_to:target,title,brief,due_at:due,state:'assigned',last_actor_id:actor});
  return done(!r.error);
 }
 const id=String(f.get('project_id')??''),revision=Number(f.get('revision'));
 if(!isUuid(id)||!Number.isSafeInteger(revision)||revision<1)return new Response(null,{status:400});
 const r=await admin.from('suite_enterprise_projects').select('id,organization_id,assigned_by,assigned_to,title,brief,due_at,evidence,review_note,state,revision,created_at,updated_at')
  .eq('organization_id',org).eq('id',id).maybeSingle();
 if(r.error||!r.data)return new Response(null,{status:404});
 const p=r.data as CorporateProject;if(p.revision!==revision||!projectTransition(p,actor,action))return new Response(null,{status:409});
 const target=await admin.from('organization_memberships').select('active')
  .eq('organization_id',org).eq('user_id',p.assigned_to).eq('active',true).maybeSingle();
 if(!target.data||target.error)return new Response(null,{status:403});
 let update:Record<string,unknown>={revision:p.revision+1,updated_at:new Date().toISOString(),last_actor_id:actor};
 if(action==='submit'){
  const evidence=String(f.get('evidence')??'').trim();if(evidence.length<10||evidence.length>5000)return new Response(null,{status:400});
  update={...update,evidence,state:'submitted',review_note:''};
 }else{
  const c=await trainingPlanContext(org);
  if(!c||c.user.id!==actor||!c.people.some(x=>x.user_id===p.assigned_to))return new Response(null,{status:403});
  if(action==='cancel')update={...update,state:'cancelled'};
  else {
   const review=String(f.get('review_note')??'').trim();
   if(review.length<10||review.length>2000)return new Response(null,{status:400});
   update={...update,state:action==='approve'?'approved':'changes_requested',review_note:review};
  }
 }
 const saved=await admin.from('suite_enterprise_projects').update(update).eq('id',id).eq('organization_id',org)
  .eq('state',p.state).eq('revision',revision).select('id').maybeSingle();
 return done(!saved.error&&Boolean(saved.data));
}

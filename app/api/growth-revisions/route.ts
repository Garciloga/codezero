import {randomUUID} from 'node:crypto';
import {workspaceUser} from '../../../lib/workspace-server';
import {createAdminSupabase} from '../../../lib/admin';
import {isUuid,trustedWorkspaceMutation} from '../../../lib/workspace-sandbox';
import {growthAdvancedEnabled} from '../../../lib/growth-suite/advanced-feature';
import {trainingPlanContext} from '../../../lib/training-plans-server';
import {readTrainingPerson} from '../../../lib/role-training-reader';
import {eligibleDevelopmentOffers,selectedDevelopmentGoals} from '../../../lib/growth-suite/development-offers';
import {boundedForm} from '../../../lib/bounded-form';
import {consumeRateLimit} from '../../../lib/rate-limit';
export async function POST(req:Request){
 if(!growthAdvancedEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const s=await workspaceUser();if(!s)return new Response(null,{status:401});
 const limit=await consumeRateLimit('growth-revisions:'+s.user.id,12,600);if(!limit.allowed)return new Response(null,{status:429});
 const f=await boundedForm(req,12000).catch(()=>null);if(!f)return new Response(null,{status:400});
 const org=String(f.get('organization_id')??''),action=String(f.get('action')??'');
 if(!isUuid(org))return new Response(null,{status:400});
 const back=new URL(action==='propose'?'/teams/'+org+'/growth-plan':'/plan-90',req.url);
 if(action!=='propose')back.searchParams.set('organization_id',org);
 const done=(error:{message?:string}|null)=>{back.searchParams.set(error?'error':'done',error?'SAVE_FAILED':'revision');return Response.redirect(back,303)};
 const admin=createAdminSupabase();
 if(action==='propose'){
  const id=String(f.get('plan_id')??''),target=String(f.get('target')??''),revision=Number(f.get('revision')),
   due=String(f.get('due')??''),goals=f.getAll('goal').map(String);
  const when=Date.parse(due+'T12:00:00Z');
  if(!isUuid(id)||!isUuid(target)||!Number.isSafeInteger(revision)||revision<1||
   !/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(when)||when<=Date.now()||when>Date.now()+366*86400000)
   return new Response(null,{status:400});
  const manager=await trainingPlanContext(org);
  if(!manager||manager.user.id!==s.user.id||!manager.people.some(p=>p.user_id===target))return new Response(null,{status:403});
  const plan=await manager.supabase.from('learning_development_plans').select('id,organization_id,user_id,revision,state')
   .eq('organization_id',org).eq('user_id',target).eq('id',id).maybeSingle();
  if(plan.error||!plan.data||plan.data.revision!==revision||!['accepted','commented'].includes(plan.data.state))
   return new Response(null,{status:409});
  const person=await readTrainingPerson(s,target,org).catch(()=>null);
  if(!person)return new Response(null,{status:503});
  const valid=selectedDevelopmentGoals(eligibleDevelopmentOffers(person.summary.competencies,manager.catalog,person.profile),goals);
  if(!valid)return new Response(null,{status:400});
  const result=await admin.rpc('suite_propose_growth_amendment',{
   p_org:org,p_actor:s.user.id,p_plan:id,p_goals:valid,
   p_due:new Date(when).toISOString(),p_expected:revision
  });return done(result.error);
 }
 if(action==='accept'||action==='comment'){
  const id=String(f.get('amendment_id')??''),comment=String(f.get('comment')??'').trim();
  if(!isUuid(id)||comment.length>2000||(action==='comment'&&comment.length===0))return new Response(null,{status:400});
  const own=await s.supabase.from('suite_growth_amendments').select('id,user_id,state').eq('id',id)
   .eq('organization_id',org).eq('user_id',s.user.id).eq('state','proposed').maybeSingle();
  if(own.error||!own.data)return new Response(null,{status:403});
  const res=await admin.rpc('suite_respond_growth_amendment',{p_actor:s.user.id,p_amendment:id,p_action:action,p_comment:comment});
  return done(res.error);
 }
 return new Response(null,{status:400});
}

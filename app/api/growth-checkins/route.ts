import {workspaceUser} from '../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation} from '../../../lib/workspace-sandbox';
import {growthAdvancedEnabled} from '../../../lib/growth-suite/advanced-feature';
import {currentGrowthWeek,growthCheckinInput,growthPlanAcceptedAt} from '../../../lib/growth-suite/weekly-checkins';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {boundedForm} from '../../../lib/bounded-form';
export async function POST(req:Request){
 if(!growthAdvancedEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const s=await workspaceUser();if(!s)return new Response(null,{status:401});
 const l=await consumeRateLimit('growth-checkins:'+s.user.id,20,600);if(!l.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,12000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),planId=String(form.get('plan_id')??''),week=Number(form.get('week_number'));
 if(!isUuid(org)||!isUuid(planId)||!Number.isSafeInteger(week)||week<1||week>13)return new Response(null,{status:400});
 const input=growthCheckinInput({reflection:form.get('reflection'),blocker:form.get('blocker'),next:form.get('next_action'),share:form.get('share')});
 if(!input)return new Response(null,{status:400});
 const member=await s.supabase.from('organization_memberships').select('active').eq('organization_id',org).eq('user_id',s.user.id).eq('active',true).maybeSingle();
 if(member.error||!member.data)return new Response(null,{status:403});
 const r=await s.supabase.from('learning_development_plans').select('id,organization_id,user_id,state,history,updated_at,created_at')
  .eq('id',planId).eq('organization_id',org).eq('user_id',s.user.id).eq('state','accepted').maybeSingle();
 if(r.error||!r.data||week>currentGrowthWeek(growthPlanAcceptedAt(r.data)))return new Response(null,{status:403});
 const saved=await s.supabase.from('suite_growth_checkins').upsert({
  organization_id:org,plan_id:planId,owner_id:s.user.id,week_number:week,...input,updated_at:new Date().toISOString()
 },{onConflict:'plan_id,week_number'});
 const url=new URL('/plan-90',req.url);url.searchParams.set('organization_id',org);url.searchParams.set(saved.error?'error':'done',saved.error?'SAVE_FAILED':'checkin');
 return Response.redirect(url,303);
}

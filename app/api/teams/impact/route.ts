import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {parseStudyForm} from '../../../../lib/impact-study';

/** B3.8: impact studies with aggregated measurements; owner/admin only, checked again in SQL. */
export async function POST(req:Request){
 if(!workspaceEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('impact:'+session.user.id,60,600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,20000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),study=String(form.get('study_id')??''),action=String(form.get('action')??'');
 if(!isUuid(org)||(study&&!isUuid(study)))return new Response(null,{status:400});
 const admin=createAdminSupabase(),actor=session.user.id;
 const back=(p:Record<string,string>)=>{const u=new URL(`/teams/${org}/impact`,req.url);if(study)u.searchParams.set('s',study);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 const fail=(e:{message?:string})=>back({error:['FORBIDDEN','INVALID_PLAN','NOT_FOUND'].find(k=>e.message?.includes(k))??'SAVE_FAILED'});
 if(action==='save'){
  const data=parseStudyForm(Object.fromEntries(form.entries()));if(!data)return back({error:'INVALID_STUDY'});
  const {data:id,error}=await admin.rpc('impact_study_save',{p_org:org,p_actor:actor,p_study:study||null,p_data:data});
  if(error)return fail(error);const u=new URL(`/teams/${org}/impact`,req.url);u.searchParams.set('s',String(id));u.searchParams.set('done','save');return Response.redirect(u,303);
 }
 if(action==='measure'||action==='remove'){
  const cohort=String(form.get('cohort')??''),period=String(form.get('period')??''),mean=Number(form.get('mean')),n=Number(form.get('sample_size')),source=String(form.get('source')??'').trim();
  if(!study||!['trained','comparison'].includes(cohort)||!['baseline','after'].includes(period))return new Response(null,{status:400});
  if(action==='measure'&&(!Number.isFinite(mean)||Math.abs(mean)>=1e13||!Number.isInteger(n)||n<1||n>1000000||source.length<5||source.length>500))return back({error:'INVALID_MEASURE'});
  const {error}=await admin.rpc('impact_measure',{p_org:org,p_actor:actor,p_study:study,p_cohort:cohort,p_period:period,p_mean:action==='measure'?mean:0,p_n:action==='measure'?n:1,p_source:action==='measure'?source:'removed',p_remove:action==='remove'});
  return error?fail(error):back({done:action});
 }
 return new Response(null,{status:400});
}

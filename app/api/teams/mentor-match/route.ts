import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {parseMentorPreference} from '../../../../lib/growth-suite/mentor-match';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
export async function POST(req:Request){
 if(!growthAdvancedEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const limit=await consumeRateLimit('mentor-match:'+session.user.id,12,600);if(!limit.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,10000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??'');if(!isUuid(org))return new Response(null,{status:400});
 const url=new URL('/teams/'+org+'/mentor-match',req.url);
 const member=await session.supabase.from('organization_memberships').select('active')
  .eq('organization_id',org).eq('user_id',session.user.id).eq('active',true).maybeSingle();
 if(member.error||!member.data)return new Response(null,{status:403});
 const action=String(form.get('action')??'');
 if(action==='remove'){
  const result=await session.supabase.from('suite_mentor_preferences').delete().eq('organization_id',org).eq('user_id',session.user.id);
  url.searchParams.set(result.error?'error':'done',result.error?'SAVE_FAILED':'removed');return Response.redirect(url,303);
 }
 if(action!=='save')return new Response(null,{status:400});
 const data=parseMentorPreference({topics:form.getAll('topic'),language:form.get('language'),consent:form.get('consent')});
 if(!data)return new Response(null,{status:400});
 // No service-role write: RLS protects this user's only preference row.
 const result=await session.supabase.from('suite_mentor_preferences').upsert({
  organization_id:org,user_id:session.user.id,topics:data.topics,language:data.language,
  open_to_mentor:data.open_to_mentor,consent_at:data.open_to_mentor?new Date().toISOString():null,
  updated_at:new Date().toISOString()
 },{onConflict:'organization_id,user_id'});
 url.searchParams.set(result.error?'error':'done',result.error?'SAVE_FAILED':'saved');
 return Response.redirect(url,303);
}

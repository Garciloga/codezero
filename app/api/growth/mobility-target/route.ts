import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {roleTrainingEnabled} from '../../../../lib/role-training-server';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {ROLE_WORKFLOWS} from '../../../../lib/career-role-workflows';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';

/** Employee-owned aspiration only, never changes organization membership or assigns a job. */
export async function POST(req:Request){
 if(!growthAdvancedEnabled()||!roleTrainingEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const s=await workspaceUser();if(!s)return new Response(null,{status:401});
 const rate=await consumeRateLimit('mobility-goal:'+s.user.id,12,600);
 if(!rate.allowed)return new Response(null,{status:429});
 const f=await boundedForm(req,5000).catch(()=>null);if(!f)return new Response(null,{status:400});
 const org=String(f.get('organization_id')??''),action=String(f.get('action')??'');
 if(!isUuid(org)||!['save','remove'].includes(action))return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const member=await admin.from('organization_memberships')
  .select('active,member_kind,learning_position_key').eq('organization_id',org).eq('user_id',s.user.id)
  .eq('active',true).maybeSingle();
 if(member.error||!member.data||member.data.member_kind==='partner')return new Response(null,{status:403});
 const target=String(f.get('target')??'');
 const motivation=String(f.get('motivation')??'').trim();
 if(action==='save'){
  if(!Object.hasOwn(ROLE_WORKFLOWS,target)||target===member.data.learning_position_key||motivation.length>1000)
   return new Response(null,{status:400});
  const positions=await admin.from('organization_memberships').select('learning_position_key,member_kind')
   .eq('organization_id',org).eq('active',true);
  if(positions.error||!positions.data?.some(x=>x.learning_position_key===target&&x.member_kind!=='partner'))
   return new Response(null,{status:403});
  const r=await s.supabase.from('suite_career_targets').upsert({
    organization_id:org,user_id:s.user.id,target_position_key:target,motivation,updated_at:new Date().toISOString()
   },{onConflict:'organization_id,user_id'});
  if(r.error)return new Response(null,{status:503});
 }else{
  const r=await s.supabase.from('suite_career_targets').delete().eq('organization_id',org).eq('user_id',s.user.id);
  if(r.error)return new Response(null,{status:503});
 }
 const url=new URL('/growth/mobility',req.url);
 url.searchParams.set('saved',action==='save'?'yes':'removed');
 return Response.redirect(url,303);
}

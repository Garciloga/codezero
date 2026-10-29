import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedForm} from '../../../../lib/bounded-form';
import {SKILL_ENDORSEMENT_TAGS} from '../../../../lib/orbit-skill-endorsements';
import {orbitPeerEndorsementsEnabled} from '../../../../lib/orbit-peer-feature';

export async function POST(req:Request){
 if(!orbitPeerEndorsementsEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const ctx=await workspaceUser();if(!ctx)return new Response(null,{status:401});
 const rate=await consumeRateLimit('skill-endorsement:'+ctx.user.id,15,600);
 if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,2500).catch(()=>null);
 if(!form)return new Response(null,{status:413});
 const org=String(form.get('organization_id')??''),action=String(form.get('action')??'');
 if(!isUuid(org))return new Response(null,{status:400});
 const back=(status:string)=>Response.redirect(new URL('/teams/'+org+'/endorsements?status='+status,req.url),303);
 const db=createAdminSupabase();
 if(action==='consent'){
  const enabled=form.get('enabled')==='yes';
  const {error}=await db.rpc('orbit_set_skill_consent',{p_org:org,p_actor:ctx.user.id,p_enabled:enabled});
  return back(error?'error':'saved');
 }
 if(action==='give'){
  const team=String(form.get('team_id')??''),subject=String(form.get('subject_id')??''),skill=String(form.get('skill')??'');
  if(!isUuid(team)||!isUuid(subject)||!SKILL_ENDORSEMENT_TAGS.some(t=>t.key===skill))return new Response(null,{status:400});
  const {data,error}=await db.rpc('orbit_give_skill_endorsement',{p_org:org,p_team:team,p_actor:ctx.user.id,p_subject:subject,p_skill:skill});
  return back(error?'error':data?'sent':'existing');
 }
 return new Response(null,{status:400});
}

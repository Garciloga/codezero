import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {trustedWorkspaceMutation,isUuid} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {toolLabsEnabled} from '../../../../lib/tool-labs';
import {MANUAL_MILESTONE_KEYS} from '../../../../lib/people-development';

/** Confirms or revokes a manual onboarding milestone. The RPC enforces manage rights and blocks self-confirmation. */
export async function POST(req:Request){
 if(!toolLabsEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('onboarding:'+session.user.id,60,600);if(!rate.allowed)return new Response(null,{status:429});
 let f:FormData;try{f=await boundedForm(req,8000);}catch{return new Response(null,{status:413});}
 const org=String(f.get('organization_id')??''),user=String(f.get('user_id')??''),key=String(f.get('milestone')??''),action=String(f.get('action')??''),note=String(f.get('note')??'').slice(0,500);
 if(!isUuid(org)||!isUuid(user)||!MANUAL_MILESTONE_KEYS.includes(key)||!['confirm','revoke'].includes(action))return new Response(null,{status:400});
 const {error}=await createAdminSupabase().rpc('set_onboarding_milestone_v2',{p_org:org,p_actor:session.user.id,p_user:user,p_key:key,p_confirm:action==='confirm',p_note:note||null});
 return Response.redirect(new URL(`/teams/${org}/onboarding?result=${error?'failed':'saved'}#person-${user}`,process.env.NEXT_PUBLIC_APP_URL??req.url),303);
}

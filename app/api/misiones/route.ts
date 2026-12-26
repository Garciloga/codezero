import {boundedForm} from '../../../lib/bounded-form';
import {trustedWorkspaceMutation} from '../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {supportSession} from '../../../lib/support-session';
import {workspaceUser} from '../../../lib/workspace-server';
import {createAdminSupabase} from '../../../lib/admin';
import {findTrainingActivity} from '../../../lib/role-training-content';
import {decodeMissionForm, internalMissionsEnabled, missionError, missionRpc} from '../../../lib/evolution/mission-market';

const headers={'Cache-Control':'private, no-store'};
/**
 * Mercado interno de misiones. Writes go only through the SQL functions of migration 20261114120000, which
 * re-check the actor's active membership, role, the access graph, the active-mission cap and every transition.
 * The actor id comes from the verified session; the service client is used solely for that RPC.
 * Nothing here writes evidence: validation stays in the existing review pipeline.
 */
export async function POST(req:Request){
 if(!internalMissionsEnabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req)||await supportSession())return new Response(null,{status:403,headers});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('missions:'+session.user.id,30,600)).allowed)return new Response(null,{status:429,headers});
 let f:FormData;try{f=await boundedForm(req,16000);}catch{return new Response(null,{status:413,headers});}
 const action=decodeMissionForm(f);if(!action)return new Response(null,{status:400,headers});
 if(action.action==='save'&&!findTrainingActivity(action.input.activity))return new Response(null,{status:400,headers});
 const {fn,args}=missionRpc(session.user.id,action);
 const {error}=await createAdminSupabase().rpc(fn,args);
 const back=new URL('/misiones?'+new URLSearchParams({organization_id:action.organizationId,...(error?{error:missionError(error.message)}:{done:action.action})}),req.url);
 return Response.redirect(back,303);
}

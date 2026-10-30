import {boundedForm} from '../../../lib/bounded-form';
import {trustedWorkspaceMutation} from '../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {supportSession} from '../../../lib/support-session';
import {workspaceUser} from '../../../lib/workspace-server';
import {createAdminSupabase} from '../../../lib/admin';
import {findTrainingActivity} from '../../../lib/role-training-content';
import {challengeError,challengeRpc,challengesEnabled,decodeChallengeForm} from '../../../lib/evolution/challenge-bank';

const headers={'Cache-Control':'private, no-store'};
/**
 * Writes go only through the SQL functions of migration 20261103110000, which re-check the
 * actor's active membership, role, the access graph for invitations and every transition.
 * The actor id comes from the verified session; the service client is used solely for that RPC.
 */
export async function POST(req:Request){
 if(!challengesEnabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req)||await supportSession())return new Response(null,{status:403,headers});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('challenges:'+session.user.id,30,600)).allowed)return new Response(null,{status:429,headers});
 let f:FormData;try{f=await boundedForm(req,16000);}catch{return new Response(null,{status:413,headers});}
 const action=decodeChallengeForm(f);if(!action)return new Response(null,{status:400,headers});
 if(action.action==='save'&&!findTrainingActivity(action.input.activity))return new Response(null,{status:400,headers});
 const {fn,args}=challengeRpc(session.user.id,action);
 const {error}=await createAdminSupabase().rpc(fn,args);
 const back=new URL('/retos?'+new URLSearchParams({organization_id:action.organizationId,...(error?{error:challengeError(error.message)}:{done:action.action})}),req.url);
 return Response.redirect(back,303);
}

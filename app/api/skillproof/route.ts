import {boundedForm} from '../../../lib/bounded-form';
import {trustedWorkspaceMutation} from '../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {supportSession} from '../../../lib/support-session';
import {workspaceUser} from '../../../lib/workspace-server';
import {createAdminSupabase} from '../../../lib/admin';
import {decodeProofForm,newShareToken,proofError,proofRpc,skillproofLinksEnabled} from '../../../lib/evolution/skillproof/proofs';

const headers={'Cache-Control':'private, no-store'};
/**
 * Writes only through migration 20261102100000 functions, which re-check membership, the access
 * graph, independence of the reviewer, pinned evidence and every transition. The actor comes from
 * the verified session. A new share token is generated here, stored only as SHA-256, and returned
 * once in the URL fragment (never sent back to a server or logged).
 */
export async function POST(req:Request){
 if(!skillproofLinksEnabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req)||await supportSession())return new Response(null,{status:403,headers});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('skillproof:'+session.user.id,30,600)).allowed)return new Response(null,{status:429,headers});
 let f:FormData;try{f=await boundedForm(req,8000);}catch{return new Response(null,{status:413,headers});}
 const action=decodeProofForm(f);if(!action)return new Response(null,{status:400,headers});
 const token=action.action==='link'?newShareToken():null;
 const {fn,args}=proofRpc(session.user.id,action,token?.hash);
 const {error}=await createAdminSupabase().rpc(fn,args);
 const back=new URL('/skillproof?'+new URLSearchParams(error?{error:proofError(error.message)}:{done:action.action}),req.url);
 if(token&&!error)back.hash='share='+token.token;
 return Response.redirect(back,303);
}

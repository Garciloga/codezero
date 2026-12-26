import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {workspaceSession} from '../../../../../lib/internal-workspace-server';
import {isWorkspace} from '../../../../../lib/internal-workspaces';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
export async function POST(req:Request,{params}:{params:Promise<{module:string}>}){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const {module}=await params;
 if(!isWorkspace(module)||module==='audit')return new Response(null,{status:404});
 const session=await workspaceSession(module,true);if(!session)return new Response(null,{status:403});
 const rate=await consumeRateLimit('internal-workspace:'+session.user.id,90,3600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,24000).catch(()=>null);if(!form)return new Response(null,{status:413});
 const payload:Record<string,string>={};
 for(const [key,value] of form){if(typeof value!=='string'||value.length>8000)return new Response(null,{status:400});payload[key]=value.trim();}
 const action=payload.action;if(!['create','update','resolve_alert'].includes(action))return new Response(null,{status:400});
 const {error}=await createAdminSupabase().rpc('internal_workspace_mutate',{p_actor:session.user.id,p_module:module,p_action:action,p_payload:payload});
 const result=error?(error.message.includes('CONFLICT')?'conflict':'failed'):'saved';
 return NextResponse.redirect(new URL(`/internal/${module}?result=${result}`,req.url),303);
}

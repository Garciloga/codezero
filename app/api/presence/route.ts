import {createServerSupabase} from '../../../lib/supabase-server';
import {createAdminSupabase} from '../../../lib/admin';
import {trustedWorkspaceMutation,workspaceEnabled} from '../../../lib/workspace-sandbox';
import {supportSession} from '../../../lib/support-session';
import {boundedJson} from '../../../lib/bounded-json';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {validPresencePing} from '../../../lib/platform-presence';

const headers={'Cache-Control':'private, no-store'};

export async function POST(req:Request){
  if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403,headers});
  if(!workspaceEnabled())return new Response(null,{status:404,headers});
  if(await supportSession())return new Response(null,{status:403,headers});
  const {data:{user},error:authError}=await (await createServerSupabase()).auth.getUser();
  if(authError||!user)return new Response(null,{status:401,headers});
  let payload:unknown;
  try{payload=await boundedJson(req,512);}catch{return new Response(null,{status:400,headers});}
  if(!validPresencePing(payload))return new Response(null,{status:400,headers});
  if(!(await consumeRateLimit('platform-presence:'+user.id,120,60)).allowed)return new Response(null,{status:429,headers});
  try{
    const {data,error}=await createAdminSupabase().rpc('record_platform_presence',{
      p_user:user.id,p_session:payload.session,
      p_connected:payload.connected,p_active:payload.active,
    });
    if(error)return new Response(null,{status:503,headers});
    return new Response(null,{status:data?204:403,headers});
  }catch{return new Response(null,{status:503,headers});}
}

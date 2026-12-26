import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {weeklyLeagueEnabled} from '../../../../lib/weekly-league';
/** Activar o desactivar la liga de la organización. Solo owner/admin, comprobado en SQL. */
export async function POST(req:Request){
 if(!workspaceEnabled()||!weeklyLeagueEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('weekly-league:'+session.user.id,20,600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,2048).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),enabled=String(form.get('enabled')??'');
 if(!isUuid(org)||!['1','0'].includes(enabled))return new Response(null,{status:400});
 const {error}=await createAdminSupabase().rpc('set_weekly_league',{p_org:org,p_actor:session.user.id,p_enabled:enabled==='1'});
 const u=new URL('/teams/'+org+'/league',req.url);u.searchParams.set(error?'error':'done',error?(error.message?.includes('FORBIDDEN')?'FORBIDDEN':'SAVE_FAILED'):enabled==='1'?'enabled':'disabled');
 return Response.redirect(u,303);
}

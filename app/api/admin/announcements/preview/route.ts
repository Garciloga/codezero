import {createServerSupabase} from '../../../../../lib/supabase-server';
import {requireOwner} from '../../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {supportSession} from '../../../../../lib/support-session';
import {isUuid,ANNOUNCEMENT_ROLES} from '../../../../../lib/announcements-policy.mjs';
// Vista previa del alcance: la base cuenta con la misma regla que decide la visibilidad.
const headers={'Cache-Control':'private, no-store'};
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req)||await supportSession())return new Response(null,{status:403,headers});
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return new Response(null,{status:401,headers});
 try{await requireOwner(user.id);}catch{return new Response(null,{status:403,headers});}
 if(!(await consumeRateLimit('announcement-preview:'+user.id,240,600)).allowed)return new Response(null,{status:429,headers});
 const b=await req.json().catch(()=>null) as {organization_id?:unknown;roles?:unknown;teams?:unknown;users?:unknown}|null;
 const arr=(v:unknown,max:number)=>Array.isArray(v)&&v.length<=max?v.map(String):null;
 const org=b?.organization_id==null||b.organization_id===''?null:String(b.organization_id);
 const roles=arr(b?.roles,10),teams=arr(b?.teams,100),users=arr(b?.users,500);
 if(!b||(org&&!isUuid(org))||!roles||!teams||!users||roles.some(r=>!Object.hasOwn(ANNOUNCEMENT_ROLES,r))||!teams.every(isUuid)||!users.every(isUuid)||(teams.length&&!org))return new Response(null,{status:400,headers});
 const {data,error}=await supabase.rpc('announcement_audience_count',{p_org:org,p_roles:roles,p_teams:teams,p_users:users});
 if(error)return new Response(null,{status:/FORBIDDEN/.test(error.message)?403:503,headers});
 return Response.json({count:data},{headers});
}

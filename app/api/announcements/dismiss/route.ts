import {createServerSupabase} from '../../../../lib/supabase-server';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {supportSession} from '../../../../lib/support-session';
import {isUuid} from '../../../../lib/announcements-policy.mjs';
const headers={'Cache-Control':'private, no-store'};
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req)||await supportSession())return new Response(null,{status:403,headers});
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('announcement-dismiss:'+user.id,60,600)).allowed)return new Response(null,{status:429,headers});
 const body=await req.json().catch(()=>null) as {id?:unknown}|null;
 if(!body||!isUuid(body.id))return new Response(null,{status:400,headers});
 const {error}=await supabase.rpc('announcement_dismiss',{p_id:body.id});
 if(error){const status=/MANDATORY/.test(error.message)?409:/NOT_FOUND/.test(error.message)?404:503;return Response.json({error:status===409?'ANNOUNCEMENT_MANDATORY':'UNAVAILABLE'},{status,headers});}
 return Response.json({ok:true},{headers});
}

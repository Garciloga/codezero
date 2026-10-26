import {boundedForm} from '../../../lib/bounded-form';
import {trustedWorkspaceMutation,isUuid} from '../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {supportSession} from '../../../lib/support-session';
import {createServerSupabase,getServerUser} from '../../../lib/supabase-server';
import {adaptiveAcademyEnabled} from '../../../lib/adaptive-academy-server';
import {parseFeedbackForm} from '../../../lib/adaptive-academy';

/** Records dismiss/postpone/restore as the signed-in person. The session client is used on
 * purpose: RLS decides identity and organization membership; nothing is trusted from the form. */
export async function POST(req:Request){
 const headers={'Cache-Control':'private, no-store'};
 if(!adaptiveAcademyEnabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req)||await supportSession())return new Response(null,{status:403,headers});
 const {data:{user}}=await getServerUser();if(!user)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('learning-recommendations:'+user.id,30,600)).allowed)return new Response(null,{status:429,headers});
 let f:FormData;try{f=await boundedForm(req,4000);}catch{return new Response(null,{status:413,headers});}
 const input=parseFeedbackForm(Object.fromEntries(['request_id','recommendation_id','activity_key','competency','action','organization_id'].map(k=>[k,f.get(k)])),new Date());
 if(!input||(input.organization_id!==null&&!isUuid(input.organization_id)))return new Response(null,{status:400,headers});
 const supabase=await createServerSupabase();
 // Same request_id on retry is absorbed by the unique key; no duplicate event is written.
 const {error}=await supabase.from('learning_recommendation_feedback').upsert({...input,user_id:user.id},{onConflict:'user_id,request_id',ignoreDuplicates:true});
 if(error)return Response.json({error:'FEEDBACK_SAVE_FAILED'},{status:409,headers});
 return Response.redirect(new URL('/inicio',req.url),303);
}

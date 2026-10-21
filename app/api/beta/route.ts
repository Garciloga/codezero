import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../lib/admin';
import {getServerUser} from '../../../lib/supabase-server';
import {isTrustedBrowserRequest} from '../../../lib/security';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {boundedForm} from '../../../lib/bounded-form';
import {closedBetaEnabled} from '../../../lib/operations-feature';
import {parseBetaFeedback} from '../../../lib/closed-beta';
/** Participant actions: consent, withdraw and feedback. The RPC checks the participant itself. */
export async function POST(req:Request){
 if(!closedBetaEnabled())return new Response(null,{status:404});
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const {data:{user}}=await getServerUser();if(!user)return NextResponse.redirect(new URL('/login',req.url),303);
 const rate=await consumeRateLimit('beta:'+user.id,30,3600);if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,8000);}catch{return new Response(null,{status:413});}
 const action=String(form.get('action')??''),admin=createAdminSupabase();let result;
 if(action==='consent'&&form.get('accept')==='1')result=await admin.rpc('beta_set_status',{p_actor:user.id,p_user:user.id,p_status:'active'});
 else if(action==='withdraw')result=await admin.rpc('beta_set_status',{p_actor:user.id,p_user:user.id,p_status:'withdrawn'});
 else if(action==='feedback'){
  const feedback=parseBetaFeedback(form.get('rating'),form.get('message'),form.get('area'));if(!feedback)return NextResponse.redirect(new URL('/beta?result=invalid',req.url),303);
  result=await admin.rpc('beta_submit_feedback',{p_user:user.id,p_area:feedback.area,p_rating:feedback.rating,p_message:feedback.message});
 }else return new Response(null,{status:400});
 return NextResponse.redirect(new URL('/beta?result='+(result.error?'failed':'saved'),req.url),303);
}

import {networkEnvironmentEnabled} from '../../../../lib/talent/network/policy';
import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedForm} from '../../../../lib/bounded-form';
import {invitationHash,validInvitationToken} from '../../../../lib/talent/network/invitation.ts';
import {getServerUser} from '../../../../lib/supabase-server';
import {contactHash,normalizeEmail} from '../../../../lib/talent/network/identity.ts';
import {integrationEnabled} from '../../../../lib/talent/integration/policy.ts';
/** La persona acepta o rechaza la invitación; solo así pasa a candidata (o se retira). */
export async function POST(req:Request){
 if(!networkEnvironmentEnabled(process.env))return Response.json({code:"TALENT_DISABLED"},{status:404});
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const ip=(req.headers.get('x-forwarded-for')??'').split(',')[0].trim()||'unknown';
 const rate=await consumeRateLimit('talent-invitation:'+ip,20,3600);if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,4000);}catch{return new Response(null,{status:413});}
 const token=form.get('token'),decision=String(form.get('decision')??'');
 const back=(r:string)=>NextResponse.redirect(new URL('/talento/invitacion?result='+r,req.url),303);
 if(!validInvitationToken(token)||!['accept','decline'].includes(decision))return back('invalid');
 if(!integrationEnabled(process.env))return back('invalid');
 let userId:string|null=null,emailHash:string|null=null;
 if(decision==='accept'){
  const {data:{user}}=await getServerUser();
  if(!user?.email_confirmed_at||!user.email){
   const target=new URL('/login',req.url);target.searchParams.set('next','/talento/invitacion?token='+token);
   return NextResponse.redirect(target,303);
  }
  userId=user.id;emailHash=contactHash(normalizeEmail(user.email));
 }
 const {data,error}=await createAdminSupabase().rpc('talent12_network_decide',{
  p_hash:invitationHash(token),p_user:userId,p_email_hash:emailHash,p_decision:decision,
  p_processing:form.get('processing')==='on',p_sharing:form.get('sharing')==='on',
  p_assessments:form.get('assessments')==='on',p_pool:form.get('talent_pool')==='on',
 });
 if(error)return back('invalid');
 if(decision==='accept'&&typeof data?.organizationId==='string')return NextResponse.redirect(new URL('/talent/candidate/'+data.organizationId,req.url),303);
 return back('declined');
}

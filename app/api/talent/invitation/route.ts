import {networkEnvironmentEnabled} from '../../../../lib/talent/network/policy';
import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedForm} from '../../../../lib/bounded-form';
import {invitationHash,invitationUsable,validInvitationToken} from '../../../../lib/talent/network/invitation.ts';
import {recordTalentAudit} from '../../../../lib/talent/network/server.ts';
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
 const admin=createAdminSupabase(),hash=invitationHash(token);
 const row=await admin.from('talent_network_candidates').select('id,status,invitation_expires_at,consents').eq('invitation_token_hash',hash).maybeSingle();
 if(row.error||!invitationUsable(row.data))return back('invalid');
 const now=new Date().toISOString();
 const update=decision==='accept'?{status:'candidate',invitation_token_hash:null,invitation_expires_at:null,last_activity_at:now}
  :{status:'prospect',invitation_token_hash:null,invitation_expires_at:null,consents:(row.data!.consents as {withdrawn_at?:string|null}[]).map(c=>c.withdrawn_at?c:{...c,withdrawn_at:now})};
 const r=await admin.from('talent_network_candidates').update(update).eq('id',row.data!.id).eq('invitation_token_hash',hash);
 if(r.error)return back('failed');
 if(decision==='decline')await admin.from('talent_network_outreach_tasks').update({status:'cancelled'}).eq('candidate_id',row.data!.id).eq('status','pending');
 await recordTalentAudit(admin,{actor:'candidate',action:decision==='accept'?'invitation_accepted':'invitation_declined',subject:row.data!.id});
 return back(decision==='accept'?'accepted':'declined');
}

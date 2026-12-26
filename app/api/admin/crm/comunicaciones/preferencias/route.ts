import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../lib/bounded-form';

export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())
  return new Response(null,{status:404});
 const quota=await consumeRateLimit('harkat-preferences:'+staff.user.id,30,3600);
 if(!quota.allowed)return new Response(null,{status:429});
 let form:FormData;
 try{form=await boundedForm(req,1600);}catch{return new Response(null,{status:413});}
 const email=String(form.get('email')??'').trim().toLowerCase();
 const action=String(form.get('action')??'');
 const evidence=String(form.get('evidence')??'').trim();
 const attested=String(form.get('attested')??'');
 const back=(result:string)=>NextResponse.redirect(
  new URL('/admin/crm/comunicaciones/preferencias?result='+result,req.url),303);
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254
  ||!['consent_recorded','marketing_opt_out','delivery_blocked'].includes(action))
  return back('invalid');
 if(action==='consent_recorded'&&
  (attested!=='yes'||evidence.length<10||evidence.length>250))
  return back('evidence_required');
 const admin=createAdminSupabase();
 const response=await admin.rpc('harkat_manage_communication_preference',{
  p_actor:staff.user.id,p_email:email,p_action:action,
  p_evidence:action==='consent_recorded'?evidence:null
 });
 if(response.error||response.data!==action)return back('not_saved');
 return back('saved');
}

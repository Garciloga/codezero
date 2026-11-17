import {NextResponse} from 'next/server';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {prepareCommercialTemplate,queueCommercialTemplate} from '../../../../../../lib/harkat/commercial-template-server';
import {processHarkatEmailBatch} from '../../../../../../lib/harkat/communications-delivery-server';

export const maxDuration=60;
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('harkat-commercial-single:'+staff.user.id,30,3600);
 if(!rate.allowed)return new Response('Espera antes de volver a intentarlo.',{status:429});
 let form:FormData;try{form=await boundedForm(req,1500);}catch{return new Response(null,{status:413});}
 const account=String(form.get('account_id')??''),email=String(form.get('email')??'').trim().toLowerCase();
 const action=String(form.get('action')??'');
 if(!isUuid(account)||email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||!['preview','send'].includes(action))
  return new Response(null,{status:400});
 const home=(result:string)=>NextResponse.redirect(new URL('/admin/crm?view=cuentas&account='+account+'&result='+result+'#detalle',req.url),303);
 if(action==='send'&&(process.env.HARKAT_BULK_QUEUE_ENABLED!=='1'||process.env.HARKAT_BULK_SEND_ENABLED!=='1'
  ||process.env.HARKAT_EMAIL_SEND_MODE!=='resend'||process.env.HARKAT_EMAIL_SENDING_APPROVED!=='1'
  ||!(process.env.HARKAT_RESEND_API_KEY||process.env.RESEND_API_KEY)||!process.env.HARKAT_UNSUBSCRIBE_SECRET
  ||!process.env.NEXT_PUBLIC_APP_URL))return home('commercial_disabled');
 let id:string;
 try{
  const prepared=await prepareCommercialTemplate(staff.user.id,account,email);id=prepared.id;
  const back=(result:string)=>NextResponse.redirect(new URL('/admin/crm/comunicaciones/'+id+'?result='+result,req.url),303);
  // Existing queued/accepted/uncertain jobs are displayed, never recreated or resent.
  if(action==='preview')return back('commercial_preview');
  if(prepared.status!=='draft')return back('commercial_existing');
  await queueCommercialTemplate(staff.user.id,id,email);
  try{
   const result=await processHarkatEmailBatch({campaignId:id,actorId:staff.user.id});
   return back(result.accepted===1?'commercial_accepted':result.uncertain?'commercial_uncertain':'commercial_queued');
  }catch{return back('commercial_queued');}
 }catch{return home('commercial_unavailable');}
}

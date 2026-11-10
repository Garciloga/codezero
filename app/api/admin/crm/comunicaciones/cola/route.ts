import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {isUuid} from '../../../../../../lib/workspace-sandbox';

const back=(req:Request,id:string,result:string)=>
 NextResponse.redirect(new URL('/admin/crm/comunicaciones/'+id+'?result='+result,req.url),303);

const mxSchedule=(s:string)=>{
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s))return null;
 // Mexico City observes UTC−06:00 throughout the current scheduling horizon.
 const d=new Date(s+':00-06:00');
 if(!Number.isFinite(d.getTime()))return null;
 const displayed=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Mexico_City',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  .format(d).replace(' ','T');
 return displayed===s?d:null;
};
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 // Even queueing a campaign needs a separate deliberate feature activation.
 // The delivery worker has a second, independent gate.
 if(process.env.HARKAT_BULK_QUEUE_ENABLED!=='1')return new Response('Queue disabled',{status:503});
 const rate=await consumeRateLimit('harkat-queue:'+staff.user.id,5,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,1600);}catch{return new Response(null,{status:413});}
 const id=String(form.get('campaign_id')??'');
 if(!isUuid(id)||form.get('action')!=='queue')return new Response(null,{status:400});
 const mode=String(form.get('mode')??'');
 let schedule:Date|null=null;
 if(mode==='now')schedule=new Date();
 if(mode==='later')schedule=mxSchedule(String(form.get('scheduled_at')??''));
 if(!schedule)return back(req,id,'invalid_schedule');
 const admin=createAdminSupabase();
 const {data:draft,error}=await admin.from('harkat_communication_campaigns')
  .select('id,status,recipient_count').eq('id',id).eq('created_by',staff.user.id).maybeSingle();
 if(error||!draft||draft.status!=='prepared')return new Response(null,{status:404});
 const result=await admin.rpc('harkat_queue_communication',{
  p_campaign:id,p_actor:staff.user.id,p_run_after:schedule.toISOString()
 });
 if(result.error||result.data!==draft.recipient_count)return back(req,id,'queue_failed');
 return back(req,id,'queued');
}

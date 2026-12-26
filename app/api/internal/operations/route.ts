import {randomUUID} from 'node:crypto';
import {opsSession} from '../../../../lib/ops-access';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {uuidOk} from '../../../../lib/finops';
import {jobKindOk} from '../../../../lib/ops';
/** Manual retry/cancel of jobs, run-now of a scheduled kind and lifting an email suppression. All audited. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const s=await opsSession();if(!s)return Response.json({error:'FORBIDDEN'},{status:403});
 const rate=await consumeRateLimit('ops-panel:'+s.user.id,30,600);if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const form=await boundedForm(req,2000).catch(()=>null);if(!form)return Response.json({error:'INVALID_FORM'},{status:400});
 const text=(k:string)=>String(form.get(k)??'').trim(),action=text('action'),page=new URL('/internal/operations',req.url);
 let ok=false;
 if((action==='retry'||action==='cancel')&&uuidOk(text('job_id'))){const r=await s.admin.rpc('ops_manual',{p_actor:s.user.id,p_job:text('job_id'),p_action:action});ok=!r.error&&r.data===true;}
 else if(action==='run_now'&&jobKindOk(text('kind'))){
  const r=await s.admin.rpc('ops_enqueue',{p_kind:text('kind'),p_dedupe:text('kind')+'@manual:'+randomUUID(),p_payload:{manual:true},p_priority:5,p_actor:s.user.id});
  ok=!r.error;if(ok)await s.admin.from('admin_audit_log').insert({actor_user_id:s.user.id,action:'ops_job_run_now',target_type:'ops_job',target_id:String(r.data),metadata:{kind:text('kind')}});
 }else if(action==='unsuppress'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text('email'))&&form.get('confirmed')==='1'){const r=await s.admin.rpc('notify_unsuppress',{p_actor:s.user.id,p_email:text('email')});ok=!r.error&&r.data===true;}
 else return Response.json({error:'INVALID_ACTION'},{status:400});
 page.searchParams.set(ok?'saved':'error',ok?action:'REJECTED');return Response.redirect(page,303);
}

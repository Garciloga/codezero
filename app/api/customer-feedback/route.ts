import {getServerUser} from '../../../lib/supabase-server';
import {createAdminSupabase} from '../../../lib/admin';
import {companyContext} from '../../../lib/company-server';
import {supportSession} from '../../../lib/support-session';
import {boundedForm} from '../../../lib/bounded-form';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {isTrustedBrowserRequest} from '../../../lib/security';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const notice='2026-11-customer-pulse-v1';
const returnTo=(org:string,result:string,request:Request)=>{
 const url=new URL('/customer-feedback/'+org,request.url);
 url.searchParams.set('result',result);
 return Response.redirect(url,303);
};
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const {data:{user}}=await getServerUser();
 if(!user||await supportSession())return new Response(null,{status:403});
 const form=await boundedForm(req,3000).catch(()=>null);
 if(!form)return new Response(null,{status:400});
 const val=(key:string)=>String(form.get(key)??'').trim();
 const org=val('organization_id'),action=val('action');
 if(!uuid.test(org))return new Response(null,{status:400});
 const rate=await consumeRateLimit('customer-pulse:'+user.id,12,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 const admin=createAdminSupabase();
 if(action==='withdraw'){
  // A user may withdraw their own rating even if organization access later ended.
  const withdrawn=await admin.rpc('crm_withdraw_customer_pulse',{p_org:org,p_user:user.id});
  return returnTo(org,withdrawn.error?'failed':'withdrawn',req);
 }
 if(action!=='submit')return new Response(null,{status:400});
 const context=await companyContext(org);
 if(!context||context.user.id!==user.id)return new Response(null,{status:403});
 if(val('consent')!=='yes'||val('notice_version')!==notice)return new Response(null,{status:400});
 const rawCsat=val('csat'),rawNps=val('nps');
 const csat=Number(rawCsat),nps=Number(rawNps);
 if(!rawCsat||!rawNps||!Number.isInteger(csat)||csat<1||csat>5||!Number.isInteger(nps)||nps<0||nps>10)
  return new Response(null,{status:400});
 const saved=await admin.rpc('crm_submit_customer_pulse',{
  p_org:org,p_user:user.id,p_csat:csat,p_nps:nps,p_notice_version:notice,
 });
 if(saved.error)return returnTo(org,saved.error.message.includes('CUSTOMER_PULSE_ALREADY_SUBMITTED')?'already':'failed',req);
 return returnTo(org,'sent',req);
}

import {financeSession} from '../../../../../lib/finance-access';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {refreshFinanceAlerts} from '../../../../../lib/finance-alerts-server';
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
 const s=await financeSession('finance.write');if(!s)return Response.json({error:'FORBIDDEN'},{status:403});
 const rate=await consumeRateLimit('finance-alerts:'+s.user.id,60,600);if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 const form=await boundedForm(req,2000).catch(()=>null);if(!form)return Response.json({error:'INVALID_FORM'},{status:400});
 const page=new URL('/internal/finance/alerts',req.url),action=String(form.get('action')??''),key=String(form.get('key')??'');
 if(action==='refresh'){try{await refreshFinanceAlerts(s.admin);page.searchParams.set('saved','refresh');}catch{page.searchParams.set('error','REFRESH_FAILED');}}
 else if(action==='acknowledge'&&key.length>=8&&key.length<=200){const r=await s.admin.rpc('finance_alert_acknowledge',{p_actor:s.user.id,p_key:key});page.searchParams.set(r.error||!r.data?'error':'saved',r.error||!r.data?'ACK_REJECTED':'ack');}
 else return Response.json({error:'INVALID_ACTION'},{status:400});
 return Response.redirect(page,303);
}

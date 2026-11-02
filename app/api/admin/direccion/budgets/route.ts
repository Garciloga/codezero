import {getServerUser} from '../../../../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../../../../lib/admin';
import {supportSession} from '../../../../../../lib/support-session';
import {financeEnabled} from '../../../../../../lib/finance-access';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {budgetAmountCents} from '../../../../../../lib/owner-vendor-budget';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const monthOk=(s:string)=>/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(s);
export async function POST(req:Request){
 if(!financeEnabled())return new Response(null,{status:404});
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const {data:{user}}=await getServerUser();
 if(!user||await supportSession())return new Response(null,{status:403});
 try{if((await requireAdmin(user.id)).role!=='owner')return new Response(null,{status:403});}
 catch{return new Response(null,{status:403});}
 const limited=await consumeRateLimit('owner-vendor-budget:'+user.id,40,600);
 if(!limited.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,4000).catch(()=>null);
 if(!form)return new Response(null,{status:400});
 const value=(name:string)=>String(form.get(name)??'').trim();
 const request=value('request_key'),period=value('month'),contract=value('contract_id');
 const budget=budgetAmountCents(value('budget_mxn')),version=value('version');
 if(!uuid.test(request)||!uuid.test(contract)||!monthOk(period)||budget===null||
    !/^(0|[1-9][0-9]{0,6})$/.test(version))return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const {data,error}=await admin.rpc('owner_set_vendor_budget_v1',{
  p_actor:user.id,p_request:request,p_period:period,
  p_contract:contract,p_cents:budget,p_version:Number(version),
 });
 const url=new URL('/admin/direccion/finanzas/presupuestos',req.url);
 url.searchParams.set('month',period);
 if(error||!data?.id){
  url.searchParams.set('saved','failed');
  return Response.redirect(url,303);
 }
 const verify=await admin.from('owner_vendor_budgets')
  .select('id,budget_cents,version').eq('id',data.id).maybeSingle();
 url.searchParams.set('saved',verify.error||!verify.data||
  Number(verify.data.budget_cents)!==budget?'check':'verified');
 return Response.redirect(url,303);
}

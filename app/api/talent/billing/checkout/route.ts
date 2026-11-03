import {customerCheckout,customerPortal} from '../../../../../lib/talent/finance/self-service';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {getServerUser} from '../../../../../lib/supabase-server';
import type {Plan,Channel} from '../../../../../lib/talent/finance/catalog';
export const runtime='nodejs';
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const {data:{user}}=await getServerUser();if(!user?.email_confirmed_at)return new Response(null,{status:403});
 if(!(await consumeRateLimit('talent-checkout:'+user.id,10,600)).allowed)return new Response(null,{status:429});
 try{
  const f=await boundedForm(req,4000);
  const manage=f.get('operation')==='portal';
  const result=manage?await customerPortal(String(f.get('organization'))):await customerCheckout(String(f.get('organization')),String(f.get('plan')) as Plan,String(f.get('channel')) as Channel,String(f.get('interval')) as 'month'|'year',f.get('terms')==='yes'?'talent-billing-v1':'');
  if(!result.url||new URL(result.url).hostname!==(manage?'billing.stripe.com':'checkout.stripe.com'))throw Error('CHECKOUT_UNAVAILABLE');
  return Response.redirect(result.url,303);
 }catch(e){const code=e instanceof Error?e.message:'';
  const message=code==='TALENT_TAX_REGISTRATION_REQUIRED'?'Los pagos están pendientes de completar la configuración fiscal. No se ha realizado ningún cobro.':'No fue posible abrir el pago. Verifica tu acceso y vuelve a intentarlo.';
  return Response.json({error:message},{status:/FORBIDDEN/.test(code)?403:503,headers:{'Cache-Control':'no-store'}});
 }
}

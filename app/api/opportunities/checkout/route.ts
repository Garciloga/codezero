import Stripe from 'stripe';
import {PUBLIC_TERMS_VERSION} from '../../../../lib/legal-document-version';
import {workspaceUser} from '../../../../lib/workspace-server';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {createAdminSupabase} from '../../../../lib/admin';
import {boundedJson} from '../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {opportunitiesIncluded,opportunityPrice} from '../../../../lib/opportunity-pricing';
import {supportSession} from '../../../../lib/support-session';
import {opportunitiesEnabled} from '../../../../lib/opportunities-server';

export async function POST(req:Request){
 if(!opportunitiesEnabled())return Response.json({error:'Módulo no disponible'},{status:404});
 if(!trustedWorkspaceMutation(req)||await supportSession())return Response.json({error:'Solicitud no permitida'},{status:403});
 const session=await workspaceUser();if(!session)return Response.json({error:'Inicia sesión'},{status:401});
 if(opportunitiesIncluded(session.profile))return Response.json({included:true});
 let body;try{body=await boundedJson(req,2048);}catch{return Response.json({error:'Solicitud inválida'},{status:400});}
 if(!body||typeof body!=='object'||!('paymentAuthorization' in body)||body.paymentAuthorization!==true)return Response.json({error:'Confirma el cobro mensual antes de continuar'},{status:400});
 if(!('termsAccepted' in body)||body.termsAccepted!==true)return Response.json({error:'TERMS_ACCEPTANCE_REQUIRED'},{status:400});
 if(!process.env.STRIPE_SECRET_KEY||!process.env.NEXT_PUBLIC_APP_URL)return Response.json({error:'El cobro todavía no está disponible'},{status:503});
 const limit=await consumeRateLimit('opportunity-checkout:'+session.user.id,5,600);if(!limit.allowed)return Response.json({error:'Espera unos minutos antes de reintentar'},{status:429});
 const admin=createAdminSupabase(),stripe=new Stripe(process.env.STRIPE_SECRET_KEY,{timeout:10000,maxNetworkRetries:1});
 try{
  const owner=await admin.from('profiles').select('stripe_customer_id,status').eq('id',session.user.id).single();
  if(owner.error||owner.data.status!=='active')throw Error('ACCOUNT_UNAVAILABLE');
  let customerId=owner.data.stripe_customer_id;
  if(!customerId){
   const customer=await stripe.customers.create({metadata:{user_id:session.user.id}},{idempotencyKey:'opportunities-customer-'+session.user.id});customerId=customer.id;
   const saved=await admin.from('profiles').update({stripe_customer_id:customerId}).eq('id',session.user.id).is('stripe_customer_id',null);if(saved.error)throw saved.error;
   const fresh=await admin.from('profiles').select('stripe_customer_id').eq('id',session.user.id).single();if(fresh.error||!fresh.data.stripe_customer_id)throw Error('CUSTOMER_REQUIRED');customerId=fresh.data.stripe_customer_id;
  }
  const subscriptions=await stripe.subscriptions.list({customer:customerId,status:'all',limit:100});
  if(subscriptions.has_more||subscriptions.data.some(s=>s.metadata.addon_key==='opportunities'&&!['canceled','incomplete_expired'].includes(s.status)))return Response.json({error:'Ya existe una suscripción de Mis oportunidades. Revisa su estado en facturación.'},{status:409});
  const reserved=await admin.rpc('reserve_opportunity_checkout',{p_user:session.user.id,p_amount:opportunityPrice(session.profile.plan_name??'free')});
  if(reserved.error||!reserved.data)throw Error('RESERVATION_UNAVAILABLE');
  const reservation=reserved.data as {operation_id:string;amount_cents:number;expires_at:string};
  const metadata={user_id:session.user.id,addon_key:'opportunities',billing_version:'opportunities-v1',terms_version:PUBLIC_TERMS_VERSION,terms_acceptance_confirmed:'true',terms_acceptance_confirmed_at:new Date().toISOString()};
  const integrationSuffix=reservation.operation_id.replace(/-/g,'').slice(0,8).replace(/[0-9a-f]/g,c=>String.fromCharCode(97+parseInt(c,16)));
  const checkout=await stripe.checkout.sessions.create({customer:customerId,mode:'subscription',client_reference_id:session.user.id,metadata,subscription_data:{metadata},line_items:[{quantity:1,price_data:{currency:'mxn',unit_amount:reservation.amount_cents,recurring:{interval:'month'},product_data:{name:'Mis oportunidades',description:reservation.amount_cents===4800?'Suscripción mensual con 20% de descuento por Pro':'Suscripción mensual'}}}],expires_at:Math.floor(new Date(reservation.expires_at).getTime()/1000),success_url:process.env.NEXT_PUBLIC_APP_URL+'/oportunidades?pago=pendiente',cancel_url:process.env.NEXT_PUBLIC_APP_URL+'/oportunidades',integration_identifier:'garciloga_opportunities_'+integrationSuffix},{idempotencyKey:'opportunity-checkout-'+reservation.operation_id});
  if(!checkout.url)return Response.json({error:'Esta sesión de pago ya terminó. Revisa tu acceso antes de iniciar otra.'},{status:409});
  return Response.json({url:checkout.url});
 }catch{return Response.json({error:'No se pudo preparar el pago. No confirmamos ningún cobro; revisa facturación antes de reintentar.'},{status:503});}
}

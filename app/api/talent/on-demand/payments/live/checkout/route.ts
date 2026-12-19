import {getServerUser} from '../../../../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../../../../lib/admin';
import {consumeRateLimit} from '../../../../../../../lib/rate-limit';
import Stripe from 'stripe';
import {liveTaxReady} from '../../../../../../../lib/talent/finance/live';
import {validUUID} from '../../../../../../../lib/talent/on-demand';

export const runtime='nodejs';export const dynamic='force-dynamic';
// Explicit independent OD Live gates. Legacy Talent subscriptions are not modified.
const enabled=()=>process.env.VERCEL_ENV==='production'&&process.env.TALENT_ON_DEMAND_ENABLED==='1'&&
 process.env.TALENT_OD_STRIPE_LIVE_ENABLED==='1'&&process.env.TALENT_OD_LIVE_LEGAL_APPROVED==='1'&&
 process.env.TALENT_OD_LIVE_FINANCE_APPROVED==='1'&&process.env.TALENT_OD_LIVE_TAX_APPROVED==='1';
const liveStripe=()=>{
 const key=process.env.STRIPE_SECRET_KEY;
 if(!key||!/^(sk|rk)_live_[A-Za-z0-9]+$/.test(key))throw Error('TALENT_OD_LIVE_KEY_MISSING');
 return new Stripe(key,{maxNetworkRetries:2});
};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req:Request){
 if(!enabled())return reply({code:'LIVE_CHECKOUT_DISABLED'},404);
 if(![new URL(req.url).origin,process.env.NEXT_PUBLIC_APP_URL?new URL(process.env.NEXT_PUBLIC_APP_URL).origin:null].filter(Boolean).includes(req.headers.get('origin')??''))return reply({code:'INVALID_ORIGIN'},403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({code:'INVALID_MEDIA'},415);
 const {data:{user},error}=await getServerUser();
 if(error||!user?.email_confirmed_at||!user.email)return reply({code:'AUTH_REQUIRED'},401);
 const db=createAdminSupabase();
 const [profile,account]=await Promise.all([
  db.from('profiles').select('status').eq('id',user.id).maybeSingle(),
  db.from('talent_od_accounts').select('id,contact_email').eq('owner_user_id',user.id).maybeSingle()
 ]);
 if(profile.error||account.error)return reply({code:'UNAVAILABLE'},503);
 if(profile.data?.status!=='active'||!account.data||account.data.contact_email.toLowerCase()!==user.email.toLowerCase())
  return reply({code:'FORBIDDEN'},403);
 const limiter=await consumeRateLimit('talent-od-stripe-live:'+user.id,8,3600).catch(()=>null);
 if(!limiter)return reply({code:'RATE_UNAVAILABLE'},503);
 if(!limiter.allowed)return reply({code:'RATE_LIMITED'},429);
 const raw=await req.text();if(raw.length>600)return reply({code:'INVALID_INPUT'},413);
 let body:Record<string,unknown>;
 try{body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw Error();}
 catch{return reply({code:'INVALID_INPUT'},400);}
 if(Object.keys(body).some(k=>k!=='requestId')||!validUUID(body.requestId))
  return reply({code:'INVALID_INPUT'},400);
 const requestId=body.requestId;
 const [request,quote]=await Promise.all([
  db.from('talent_od_requests').select('id,service,status,position_title')
   .eq('id',requestId).eq('owner_user_id',user.id).eq('account_id',account.data.id).maybeSingle(),
  db.from('talent_od_quotes').select('request_id,model,state,amount_cents,quote_hash,currency')
   .eq('request_id',requestId).eq('state','accepted').maybeSingle()
 ]);
 if(request.error||quote.error)return reply({code:'UNAVAILABLE'},503);
 if(!request.data||!quote.data||!quote.data.quote_hash||quote.data.currency!=='MXN')
  return reply({code:'SIGNED_QUOTE_REQUIRED'},409);
 const kind=request.data.service;
 const purpose=kind==='talent_per_use'?'talent_per_use':'headhunting_success';
 let net:number;
 if(kind==='talent_per_use'&&request.data.status==='payment_pending'&&quote.data.model==='fixed_per_use'){
  net=Number(quote.data.amount_cents);
 }else if(kind==='headhunting_success'&&request.data.status==='hired'&&quote.data.model==='success_percentage'){
  const placement=await db.from('talent_od_placements').select('fee_net_cents,quote_hash,invoice_status')
   .eq('request_id',requestId).maybeSingle();
  if(placement.error)return reply({code:'UNAVAILABLE'},503);
  if(!placement.data||placement.data.quote_hash!==quote.data.quote_hash||
   placement.data.invoice_status!=='review')return reply({code:'PLACEMENT_VERIFICATION_REQUIRED'},409);
  net=Number(placement.data.fee_net_cents);
 }else return reply({code:'SERVICE_NOT_BILLABLE'},409);
 if(!Number.isSafeInteger(net)||net<100||net>10000000000)
  return reply({code:'INVALID_AMOUNT'},400);
 let payment=await db.from('talent_od_payments').select('id,request_id,purpose,net_cents,quote_hash,stripe_mode,status,checkout_url,expires_at')
  .eq('request_id',requestId).maybeSingle();
 if(payment.error)return reply({code:'UNAVAILABLE'},503);
 if(!payment.data){
  const added=await db.from('talent_od_payments').insert({
   request_id:requestId,purpose,net_cents:net,quote_hash:quote.data.quote_hash,stripe_mode:'live'
  }).select('id,request_id,purpose,net_cents,quote_hash,stripe_mode,status,checkout_url,expires_at').maybeSingle();
  if(added.error){
   if(added.error.code!=='23505')return reply({code:'UNAVAILABLE'},503);
   payment=await db.from('talent_od_payments').select('id,request_id,purpose,net_cents,quote_hash,stripe_mode,status,checkout_url,expires_at')
    .eq('request_id',requestId).maybeSingle();
   if(payment.error)return reply({code:'UNAVAILABLE'},503);
  }else payment=added;
 }
 const row=payment.data;
 if(!row||row.stripe_mode!=='live'||row.purpose!==purpose||row.net_cents!==net||row.quote_hash!==quote.data.quote_hash)
  return reply({code:'PAYMENT_VERSION_CONFLICT'},409);
 if(row.status==='paid')return reply({code:'ALREADY_PAID'},409);
 if(row.status==='checkout_open'){
  if(row.checkout_url&&row.expires_at&&Date.parse(row.expires_at)>Date.now()){
   return reply({url:row.checkout_url,mode:'live',expiresAt:row.expires_at});
  }
  return reply({code:'EXPIRED_CHECKOUT_REQUIRES_REVIEW'},409);
 }
 let stripe;
 try{stripe=liveStripe();await liveTaxReady(stripe);}catch{return reply({code:'STRIPE_LIVE_TAX_OR_KEY_UNAVAILABLE'},503);}
 let checkout;
 try{
  const url=new URL(req.url);
  const path='/talent/on-demand/portal';
  checkout=await stripe.checkout.sessions.create({
   mode:'payment',customer_email:user.email,billing_address_collection:'required',tax_id_collection:{enabled:true},
   automatic_tax:{enabled:true},client_reference_id:requestId,
   success_url:url.origin+path+'?stripe_live=confirming',
   cancel_url:url.origin+path+'?stripe_live=cancelled',
   line_items:[{quantity:1,price_data:{currency:'mxn',unit_amount:net,
    product_data:{name:(purpose==='headhunting_success'?'Headhunting por contratación - ':'Talent por uso - ')+request.data.position_title}}}],
   metadata:{family:'garciloga_talent_ondemand_live',payment_id:row.id,request_id:requestId,purpose},
  },{idempotencyKey:'talent-od-live-checkout:'+row.id});
  if(checkout.livemode!==true)throw Error('TEST_RESOURCE_REJECTED');
 }catch{return reply({code:'STRIPE_LIVE_CHECKOUT_UNAVAILABLE'},503);}
 const target=checkout.url?new URL(checkout.url):null;
 if(checkout.mode!=='payment'||checkout.currency!=='mxn'||checkout.amount_subtotal!==net||
  !checkout.id.startsWith('cs_live_')||!target||target.protocol!=='https:'||
  target.hostname!=='checkout.stripe.com'||checkout.status!=='open')
  return reply({code:'STRIPE_LIVE_MISMATCH'},503);
 const expiresAt=new Date(checkout.expires_at*1000).toISOString();
 const saved=await db.from('talent_od_payments')
  .update({stripe_checkout_id:checkout.id,checkout_url:checkout.url,status:'checkout_open',
   expires_at:expiresAt,updated_at:new Date().toISOString()})
  .eq('id',row.id).eq('status','pending').select('id').maybeSingle();
 if(saved.error)return reply({code:'UNAVAILABLE'},503);
 if(!saved.data){
  const now=await db.from('talent_od_payments').select('checkout_url,status,expires_at')
   .eq('id',row.id).maybeSingle();
  if(now.data?.status==='checkout_open'&&now.data.checkout_url&&now.data.expires_at&&
   Date.parse(now.data.expires_at)>Date.now())return reply({url:now.data.checkout_url,mode:'live',expiresAt:now.data.expires_at});
  return reply({code:'CHECKOUT_CONFLICT'},409);
 }
 return reply({url:checkout.url,mode:'live',expiresAt});
}
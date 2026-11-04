import Stripe from 'stripe';
import {createAdminSupabase} from '../../../../../../../lib/admin';
import {validUUID} from '../../../../../../../lib/talent/on-demand';

export const runtime='nodejs';export const dynamic='force-dynamic';
const enabled=()=>process.env.VERCEL_ENV==='production'&&process.env.TALENT_ON_DEMAND_ENABLED==='1'&&
 process.env.TALENT_OD_STRIPE_LIVE_ENABLED==='1'&&process.env.TALENT_OD_LIVE_LEGAL_APPROVED==='1'&&
 process.env.TALENT_OD_LIVE_FINANCE_APPROVED==='1'&&process.env.TALENT_OD_LIVE_TAX_APPROVED==='1';
const liveStripe=()=>{
 const key=process.env.STRIPE_SECRET_KEY;
 if(!key||!/^(sk|rk)_live_[A-Za-z0-9]+$/.test(key))throw Error('STRIPE_LIVE_KEY_REQUIRED');
 return new Stripe(key,{maxNetworkRetries:2});
};
const reply=(code:string,status:number)=>Response.json({code},{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
 if(!enabled())return reply('LIVE_WEBHOOK_DISABLED',404);
 const secret=process.env.TALENT_OD_STRIPE_LIVE_WEBHOOK_SECRET;
 const signature=req.headers.get('stripe-signature');
 if(!secret||!signature||!/^whsec_[A-Za-z0-9]+$/.test(secret))return reply('SIGNATURE_REQUIRED',403);
 if(Number(req.headers.get('content-length')||0)>256000)return reply('PAYLOAD_TOO_LARGE',413);
 const payload=await req.text();if(payload.length>256000)return reply('PAYLOAD_TOO_LARGE',413);
 let stripe,event;
 try{stripe=liveStripe();event=stripe.webhooks.constructEvent(payload,signature,secret);}
 catch{return reply('INVALID_SIGNATURE',400);}
 if(!event.livemode)return reply('TEST_RESOURCE_REJECTED',403);
 if(event.type!=='checkout.session.completed')return Response.json({ignored:true});
 const session=event.data.object as Stripe.Checkout.Session;
 if(session.metadata?.family!=='garciloga_talent_ondemand_live')return Response.json({ignored:true},{headers:{'Cache-Control':'no-store'}});
 if(session.livemode!==true)return reply('TEST_RESOURCE_REJECTED',403);
 if(session.mode!=='payment'||session.payment_status!=='paid'||
  session.currency!=='mxn'||session.automatic_tax?.status!=='complete'||
  !Number.isSafeInteger(session.amount_subtotal)||Number(session.amount_subtotal)<100||
  !Number.isSafeInteger(session.amount_total)||!Number.isSafeInteger(session.total_details?.amount_tax)||
  Number(session.amount_total)!==Number(session.amount_subtotal)+Number(session.total_details?.amount_tax)||
  !session.id.startsWith('cs_live_')||session.metadata?.family!=='garciloga_talent_ondemand_live'||
  !validUUID(session.metadata?.payment_id)||!validUUID(session.metadata?.request_id)||
  !['talent_per_use','headhunting_success'].includes(session.metadata.purpose||''))
  return reply('PAYMENT_VERIFICATION_FAILED',400);
 const db=createAdminSupabase();
 const payment=await db.from('talent_od_payments')
  .select('id,request_id,purpose,net_cents,quote_hash,stripe_mode,status,stripe_checkout_id')
  .eq('id',session.metadata.payment_id).eq('request_id',session.metadata.request_id)
  .eq('purpose',session.metadata.purpose).eq('stripe_mode','live').maybeSingle();
 if(payment.error)return reply('DATABASE_UNAVAILABLE',503);
 if(!payment.data||payment.data.stripe_checkout_id!==session.id||
  payment.data.net_cents!==session.amount_subtotal)return reply('PAYMENT_NOT_FOUND',404);
 const intent=typeof session.payment_intent==='string'?session.payment_intent:
   session.payment_intent?.id??'';
 const result=await db.rpc('talent_od_commit_live_payment_v1',{
  p_payment:payment.data.id,p_session:session.id,p_event:event.id,p_intent:intent,
  p_subtotal:session.amount_subtotal,p_tax:session.total_details!.amount_tax!,
  p_total:session.amount_total!
 });
 if(result.error)return reply('PAYMENT_COMMIT_UNAVAILABLE',503);
 return Response.json({received:true},{headers:{'Cache-Control':'no-store'}});
}
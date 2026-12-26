import Stripe from 'stripe';
import {NextResponse} from 'next/server';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceProductionEnabled} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {validSeatQuantity} from '../../../../lib/seat-policy';
import {monthlyPriceId,monthlyAmount} from '../../../../lib/billing-currency';
import {eligibleDiscount} from '../../../../lib/p0/discount-eligibility-server';
import {calculateAmendmentCredit} from '../../../../lib/p0/stripe-proration-discount.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers:{'Cache-Control':'private,no-store'}});
export async function GET(req:Request){
 if(!workspaceProductionEnabled()||process.env.GARCILOGA_P0_DISCOUNT_PRORATION!=='1'||
   !process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_'))return fail('NOT_FOUND',404);
 const params=new URL(req.url).searchParams;
 const plan=params.get('plan'),seats=Number(params.get('seats'));
 if((plan!=='starter'&&plan!=='pro')||!validSeatQuantity(seats)||params.get('currency')!=='mxn')return fail('INVALID_INPUT',400);
 const supabase=await createServerSupabase();
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user)return fail('UNAUTHENTICATED',401);
 const rate=await consumeRateLimit('p0-seat-quote:'+user.id,20,300);
 if(!rate.allowed)return fail('RATE_LIMITED',429);
 const {data:profile,error}=await supabase.from('profiles')
 .select('status,stripe_customer_id,stripe_subscription_id')
 .eq('id',user.id).maybeSingle();
 if(error||!profile||profile.status!=='active'||!profile.stripe_customer_id||!profile.stripe_subscription_id)
  return fail('INVALID_SUBSCRIPTION',409);
 const priceId=monthlyPriceId(plan,'mxn');
 if(!priceId)return fail('PRICE_UNAVAILABLE',503);
 try{
  const stripe=new Stripe(process.env.STRIPE_SECRET_KEY);
  const [sub,target,openInvoices]=await Promise.all([
   stripe.subscriptions.retrieve(profile.stripe_subscription_id),
   stripe.prices.retrieve(priceId),
   stripe.invoices.list({customer:profile.stripe_customer_id,status:'open',limit:1})
  ]);
  const customer=typeof sub.customer==='string'?sub.customer:sub.customer.id;
  const item=sub.items.data[0],oldSeats=item?.quantity??0;
  if(customer!==profile.stripe_customer_id||!sub.livemode||!target.livemode||
   sub.status!=='active'||sub.pending_update||sub.items.has_more||
   sub.items.data.length!==1||sub.schedule||sub.cancel_at_period_end||
   !item||item.price.id!==priceId||seats<=oldSeats||
   target.unit_amount!==monthlyAmount(plan,'mxn')||
   openInvoices.data.length||openInvoices.has_more)return fail('NOT_A_SEAT_INCREASE',409);
  const now=Math.floor(Date.now()/1000);
  const preview=await stripe.invoices.createPreview({
    subscription:sub.id,subscription_details:{
     items:[{id:item.id,price:priceId,quantity:seats}],
     proration_date:now,proration_behavior:'always_invoice'
    }
  });
  const grant=await eligibleDiscount(createAdminSupabase(),supabase,user.id,plan,'add_seats');
  if(!grant.ok)return fail(grant.error,grant.status);
  const credit=grant.discount?calculateAmendmentCredit(preview,{
    currency:'mxn',percentOff:grant.discount.percentOff,expectedSubscriptionId:sub.id
   }):null;
  return NextResponse.json({
   seats,previousSeats:oldSeats,plan,currency:'mxn',
   amountDueCents:preview.amount_due,estimatedDiscountCents:credit?.creditCents??0,
   estimatedAmountDueCents:credit?.amountDueCents??preview.amount_due,
   percentOff:credit?.percentOff??null,quoteExpiresInSeconds:120,
   previewOnly:true,appliedToStripe:false
  },{headers:{'Cache-Control':'private,no-store'}});
 }catch{return fail('SEAT_QUOTE_UNAVAILABLE',503);}
}

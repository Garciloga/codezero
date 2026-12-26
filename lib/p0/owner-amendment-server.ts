import 'server-only';
import Stripe from 'stripe';
import type {SupabaseClient} from '@supabase/supabase-js';
import {eligibleDiscount} from './discount-eligibility-server';
import {assertCheckoutCoupon} from './checkout-coupon-guard.mjs';
import {calculateAmendmentCredit,amendmentCreditLine} from './stripe-proration-discount.mjs';
import {workspaceProductionEnabled} from '../workspace-sandbox';

type Purpose='add_seats'|'plan_upgrade';
type Plan='starter'|'pro';
type Props={
 stripe:Stripe;admin:SupabaseClient;userClient:SupabaseClient;
 actorId:string;requestId:string;subscription:Stripe.Subscription;
 currentItem:Stripe.SubscriptionItem;targetPrice:Stripe.Price;
 plan:Plan;quantity:number;purpose:Purpose;
};
export type PreparedAmendment={
 prorationDate:number;reservationId:string;requestId:string;
 creditCents:number;grossCents:number;amountDueCents:number;
 addInvoiceItems:Stripe.SubscriptionUpdateParams.AddInvoiceItem[];
};

/** Only a purpose-bound owner grant can cause an invoice credit. A separate
 * kill switch keeps all existing subscription updates at normal prices.
 */
export async function prepareOwnerAmendment(p:Props):Promise<PreparedAmendment|null>{
 const key=process.env.STRIPE_SECRET_KEY;
 if(!workspaceProductionEnabled()||process.env.GARCILOGA_P0_DISCOUNT_OWNER!=='1'||
    process.env.GARCILOGA_P0_DISCOUNT_PRORATION!=='1'||!key?.startsWith('sk_live_'))return null;
 if(p.targetPrice.currency!=='mxn'||!p.subscription.livemode||!p.targetPrice.livemode)return null;
 if(p.subscription.status!=='active'||p.subscription.pending_update||
    p.subscription.pause_collection||p.subscription.cancel_at_period_end||p.subscription.schedule||
    p.subscription.items.has_more||p.subscription.items.data.length!==1||
    p.subscription.collection_method!=='charge_automatically')return null;
 if(p.quantity<1||!Number.isSafeInteger(p.quantity))return null;
 if(p.subscription.discounts?.length||p.currentItem.discounts?.length)return null;
 if(p.subscription.automatic_tax.enabled||(p.subscription.default_tax_rates?.length??0)||
    (p.currentItem.tax_rates?.length??0))return null;
 const eligibility=await eligibleDiscount(p.admin,p.userClient,p.actorId,p.plan,p.purpose);
 if(!eligibility.ok)throw Error(eligibility.error);
 if(!eligibility.discount)return null;
 const selected=eligibility.discount;
 const coupon=await p.stripe.coupons.retrieve(selected.couponId);
 assertCheckoutCoupon({coupon,discount:selected,price:p.targetPrice,live:true,nowSeconds:Math.floor(Date.now()/1000)});
 const when=Math.floor(Date.now()/1000);
 const preview=await p.stripe.invoices.createPreview({
  subscription:p.subscription.id,
  subscription_details:{
   items:[{id:p.currentItem.id,price:p.targetPrice.id,quantity:p.quantity}],
   proration_date:when,proration_behavior:'always_invoice'
  }
 });
 const quote=calculateAmendmentCredit(preview,{
  currency:'mxn',percentOff:selected.percentOff,expectedSubscriptionId:p.subscription.id
 });
 const {data:reservation,error}=await p.admin.rpc('p0_discount_adjustment_reserve',{
  p_actor:p.actorId,p_grant_id:selected.grantId,p_request_id:p.requestId,
  p_subscription_id:p.subscription.id,p_purpose:p.purpose,p_plan:p.plan,
  p_gross:quote.grossCents,p_credit:quote.creditCents
 });
 if(error||typeof reservation!=='string')throw Error('DISCOUNT_ADJUSTMENT_NOT_AVAILABLE');
 const productId=typeof p.targetPrice.product==='string'?p.targetPrice.product:p.targetPrice.product.id;
 return {
  prorationDate:when,requestId:p.requestId,reservationId:reservation,
  creditCents:quote.creditCents,grossCents:quote.grossCents,amountDueCents:quote.amountDueCents,
  addInvoiceItems:[amendmentCreditLine({
   reservationId:reservation,creditCents:quote.creditCents,currency:'mxn',
   productId,purpose:p.purpose
  })]
 };
}
export async function releasePreparedAmendment(admin:SupabaseClient,actorId:string,requestId:string){
 const {error}=await admin.rpc('p0_discount_adjustment_release',{p_actor:actorId,p_request_id:requestId});
 if(error)throw Error('DISCOUNT_RELEASE_REQUIRES_RECONCILIATION');
}

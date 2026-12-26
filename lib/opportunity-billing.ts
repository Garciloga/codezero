import type Stripe from 'stripe';
import type {SupabaseClient} from '@supabase/supabase-js';

export function opportunitySubscription(sub:Stripe.Subscription){
 if(sub.metadata?.addon_key!=='opportunities'||sub.metadata?.billing_version!=='opportunities-v1')return false;
 const item=sub.items.data[0],price=item?.price;
 return sub.items.data.length===1&&item.quantity===1&&price.currency==='mxn'&&[4800,6000].includes(price.unit_amount??0)&&price.recurring?.interval==='month'&&price.recurring.interval_count===1;
}
/** Only retrieved Stripe objects and signed webhook events may call this adapter. */
export async function syncOpportunitySubscription(stripe:Stripe,admin:SupabaseClient,sub:Stripe.Subscription,deleted=false){
 if(!opportunitySubscription(sub))return false;
 const userId=sub.metadata.user_id;
 if(!/^[0-9a-f-]{36}$/i.test(userId??''))throw Error('OPPORTUNITY_OWNER_REQUIRED');
 const customer=typeof sub.customer==='string'?sub.customer:sub.customer.id;
 const profile=await admin.from('profiles').select('id,stripe_customer_id,status').eq('id',userId).maybeSingle();
 if(profile.error)throw profile.error;
 if(!profile.data||profile.data.status!=='active'||profile.data.stripe_customer_id!==customer)throw Error('OPPORTUNITY_CUSTOMER_MISMATCH');
 const existing=await admin.from('account_addons').select('stripe_subscription_id').eq('user_id',userId).eq('addon_key','opportunities').maybeSingle();
 if(existing.error)throw existing.error;
 if(existing.data?.stripe_subscription_id&&existing.data.stripe_subscription_id!==sub.id){
  // A canceled subscription may legitimately be replaced by a NEWER checkout,
  // but an old webhook must never resurrect an older subscription after the
  // replacement was itself canceled. Compare Stripe's immutable creation times,
  // not the arrival order of webhook events.
  const current=await stripe.subscriptions.retrieve(existing.data.stripe_subscription_id);
  const newer=Number.isSafeInteger(sub.created)&&Number.isSafeInteger(current.created)&&
    sub.created>current.created;
  if(!['canceled','incomplete_expired'].includes(current.status)||!newer)return true;
 }
 const invoiceId=typeof sub.latest_invoice==='string'?sub.latest_invoice:sub.latest_invoice?.id;
 const invoice=!deleted&&invoiceId?await stripe.invoices.retrieve(invoiceId):null;
 const paid=!deleted&&sub.status==='active'&&invoice?.status==='paid'&&invoice.amount_paid>0;
 const paidUntil=paid?new Date(sub.items.data[0].current_period_end*1000).toISOString():null;
 const saved=await admin.from('account_addons').upsert({user_id:userId,addon_key:'opportunities',catalog_key:'opportunities',status:paid?'active':deleted||sub.status==='canceled'?'canceled':sub.status==='past_due'?'past_due':'incomplete',stripe_customer_id:customer,stripe_subscription_id:sub.id,stripe_subscription_item_id:sub.items.data[0].id,current_price_id:sub.items.data[0].price.id,cancel_at_period_end:!deleted&&sub.cancel_at_period_end,paid_until:paidUntil,updated_at:new Date().toISOString()},{onConflict:'user_id,addon_key'});
 if(saved.error)throw saved.error;
 return true;
}

// Simulación de compra, upgrade, downgrade y cancelación en Stripe TEST MODE.
// Se niega a ejecutar con cualquier llave que no sea sk_test_/rk_test_. No toca producción ni Supabase.
// Uso: STRIPE_SECRET_KEY=sk_test_... node --experimental-strip-types scripts/commercial-stripe-test-mode.mjs
import Stripe from 'stripe';import assert from 'node:assert/strict';
import {catalogItem,stripeLookupKey,planChange} from '../lib/commercial-catalog.ts';
const key=process.env.STRIPE_SECRET_KEY??'';
if(!/^(sk|rk)_test_/.test(key)){console.log('NOT RUN: se requiere STRIPE_SECRET_KEY de Test Mode');process.exit(0);}
const stripe=new Stripe(key);const ready={tutor:true,customerSuccess:true};
async function price(k){const it=catalogItem(k);const lk=stripeLookupKey(k);
 const found=(await stripe.prices.list({lookup_keys:[lk],limit:1})).data[0];if(found){assert.equal(found.unit_amount,it.priceCents);return found;}
 const product=await stripe.products.create({name:`[TEST] ${it.name}`,metadata:{module_key:k}});
 return stripe.prices.create({product:product.id,currency:'mxn',unit_amount:it.priceCents,recurring:{interval:'month'},lookup_key:lk,metadata:{module_key:k}});}
const org=crypto.randomUUID();
const customer=await stripe.customers.create({email:`commercial-sim+${Date.now()}@example.com`,payment_method:'pm_card_visa',invoice_settings:{default_payment_method:'pm_card_visa'},metadata:{organization_id:org,simulation:'1'}});
const ops=planChange('starter',[],[{key:'ai_tutor',quantity:1}],ready);
let sub=await stripe.subscriptions.create({customer:customer.id,items:await Promise.all(ops.map(async o=>({price:(await price(o.key)).id,quantity:o.quantity}))),metadata:{garciloga_billing:'commercial-v1',organization_id:org},expand:['latest_invoice']});
assert.equal(sub.status,'active');assert.equal(sub.latest_invoice.status,'paid');console.log('compra OK',sub.id);
const up=planChange('starter',[{key:'ai_tutor',stripeItemId:sub.items.data[0].id,priceId:sub.items.data[0].price.id,quantity:1}],[{key:'ai_tutor',quantity:1},{key:'route_customer_success',quantity:1}],ready);
sub=await stripe.subscriptions.update(sub.id,{proration_behavior:'always_invoice',payment_behavior:'pending_if_incomplete',items:await Promise.all(up.filter(o=>o.op==='add').map(async o=>({price:(await price(o.key)).id,quantity:o.quantity})))});
assert.equal(sub.items.data.length,2);assert.equal(sub.items.data.find(i=>i.price.lookup_key==='gc_ai_tutor_month').price.unit_amount,catalogItem('ai_tutor').priceCents,'precio existente intacto');console.log('upgrade OK');
const sched=await stripe.subscriptionSchedules.create({from_subscription:sub.id});
await stripe.subscriptionSchedules.update(sched.id,{end_behavior:'release',phases:[{items:sub.items.data.map(i=>({price:i.price.id,quantity:i.quantity})),start_date:sched.phases[0].start_date,end_date:sub.items.data[0].current_period_end,proration_behavior:'none'},{items:[{price:sub.items.data.find(i=>i.price.lookup_key==='gc_ai_tutor_month').price.id,quantity:1}],proration_behavior:'none'}]});
console.log('downgrade programado al fin de periodo OK');
await stripe.subscriptionSchedules.release(sched.id);
sub=await stripe.subscriptions.update(sub.id,{cancel_at_period_end:true});assert.equal(sub.cancel_at_period_end,true);console.log('cancelación al fin de periodo OK');
await stripe.subscriptions.cancel(sub.id);await stripe.customers.del(customer.id);console.log('limpieza OK (Test Mode)');

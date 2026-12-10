import test from 'node:test';
import assert from 'node:assert/strict';
import {customOfferAmounts,validateCustomOffer,customOfferStripeMetadata,verifyCustomOfferPaidInvoice,CUSTOM_OFFER_PRODUCT} from '../lib/commercial/custom-offer-policy.mjs';
const now = Date.parse('2026-12-09T00:00:00Z');
const offer={id:'11111111-1111-4111-8111-111111111111',ownerId:'22222222-2222-4222-8222-222222222222',companyName:'Example',coreModules:['organization'],extraModules:['time_off','performance'],monthlySeatCents:7700,seats:40,state:'issued',expiresAt:'2026-12-31T00:00:00Z'};
const catalog=['organization','time_off','performance','documents'];
const binding={offerId:offer.id,ownerId:offer.ownerId,organizationId:'33333333-3333-4333-8333-333333333333',requesterId:'44444444-4444-4444-8444-444444444444',termsAccepted:true,deliveryVerified:true,noOtherActiveOrder:true,internalOrganization:false,certifiedModules:['organization','time_off','performance']};
test('negotiated monthly and annual amounts without public annual discount',()=>{
 assert.equal(customOfferAmounts(7700,40,'month').subtotalCents,308000);
 assert.equal(customOfferAmounts(7700,40,'year').subtotalCents,3696000);
 assert.throws(()=>customOfferAmounts(7700,0,'month'));
});
test('no overlapping, unknown, or uncertified modules',()=>{
 assert.throws(()=>validateCustomOffer({...offer,extraModules:['organization']},catalog));
 assert.throws(()=>validateCustomOffer({...offer,extraModules:['unknown']},catalog));
 assert.throws(()=>customOfferStripeMetadata(offer,{...binding,deliveryVerified:false},'month',catalog,now));
 assert.throws(()=>customOfferStripeMetadata(offer,{...binding,certifiedModules:[...binding.certifiedModules,'documents']},'month',catalog,now));
 assert.throws(()=>customOfferStripeMetadata(offer,binding,'month',catalog,Date.parse('2027-01-01')));
});
const order={offerId:offer.id,organizationId:binding.organizationId,requesterId:binding.requesterId,interval:'month',state:'checkout_created',checkoutSessionId:'cs_live_example',priceId:'price_example',subscriptionId:'sub_example',customerId:'cus_example'};
const subscription={id:order.subscriptionId,livemode:true,customer:order.customerId,metadata:customOfferStripeMetadata(offer,binding,'month',catalog,now),items:{data:[{quantity:40,price:{id:order.priceId,product:CUSTOM_OFFER_PRODUCT,livemode:true,currency:'mxn',unit_amount:7700,tax_behavior:'exclusive',recurring:{interval:'month',usage_type:'licensed'}}}]}};
const invoice={id:'in_example',livemode:true,status:'paid',customer:order.customerId,subscription:subscription.id,currency:'mxn',subtotal:308000,total:357280,amount_paid:357280,automatic_tax:{enabled:true,status:'complete'},lines:{data:[{price:{id:order.priceId},quantity:40,amount:308000,period:{start:now/1000,end:now/1000+31*86400}}]}};
const input={offer,order,subscription,invoice,catalogKeys:catalog,nowMs:now};
test('payment evidence requires exact offer, customer, price, seats and fully paid invoice',()=>{
 assert.equal(verifyCustomOfferPaidInvoice(input).quantity,40);
 assert.throws(()=>verifyCustomOfferPaidInvoice({...input,invoice:{...invoice,status:'open'}}));
 assert.throws(()=>verifyCustomOfferPaidInvoice({...input,invoice:{...invoice,amount_paid:1}}));
 assert.throws(()=>verifyCustomOfferPaidInvoice({...input,order:{...order,organizationId:binding.requesterId}}));
 assert.throws(()=>verifyCustomOfferPaidInvoice({...input,subscription:{...subscription,metadata:{}}}));
 assert.throws(()=>verifyCustomOfferPaidInvoice({...input,invoice:{...invoice,livemode:false}}));
});

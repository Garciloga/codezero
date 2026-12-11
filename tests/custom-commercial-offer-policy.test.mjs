import test from 'node:test';
import assert from 'node:assert/strict';
import {customOfferAmounts,validateCustomOffer,customOfferStripeMetadata,verifyCustomOfferPaidInvoice,verifyCustomOfferSandboxPaidInvoice,CUSTOM_OFFER_PRODUCT} from '../lib/commercial/custom-offer-policy.mjs';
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

import {resolveCertifiedCustomScope,auditCustomScopeExistingRights} from '../lib/commercial/custom-offer-scope-policy.mjs';
const certificate={offerId:offer.id,certifiedBy:offer.ownerId,moduleKeys:['organization','time_off','performance'],version:'v1',certifiedAt:'2026-12-08T00:00:00Z',revokedAt:null};
const mappings=[
 {offerId:offer.id,certificationVersion:'v1',moduleKey:'organization',kind:'structural',catalogKey:null,entitlementKeys:[]},
 ...['time_off','performance'].map(key=>({offerId:offer.id,certificationVersion:'v1',moduleKey:key,kind:'entitlement',catalogKey:key,entitlementKeys:[key]}))
];
const scopeCatalog=['time_off','performance'].map(key=>({key,active:true,product:'company',kind:'module',seatBased:false,entitlementKeys:[key]}));
const scopeInput={offer,certificate,mappings,catalog:scopeCatalog,nowMs:now};
test('custom scope grants exactly certified rights and only organization is structural',()=>{
 const scope=resolveCertifiedCustomScope(scopeInput);
 assert.deepEqual(scope.structuralModules,['organization']);
 assert.deepEqual(scope.entitlementKeys,['performance','time_off']);
 assert.throws(()=>resolveCertifiedCustomScope({...scopeInput,mappings:mappings.map(m=>m.moduleKey==='time_off'?{...m,kind:'structural',catalogKey:null,entitlementKeys:[]}:m)}),/CUSTOM_SCOPE_STRUCTURAL_INVALID/);
 assert.throws(()=>resolveCertifiedCustomScope({...scopeInput,certificate:{...certificate,revokedAt:'2026-12-08T12:00:00Z'}}),/CUSTOM_SCOPE_UNCERTIFIED/);
 assert.throws(()=>resolveCertifiedCustomScope({...scopeInput,catalog:scopeCatalog.map(c=>c.key==='performance'?{...c,entitlementKeys:['performance','documents']}:c)}),/CUSTOM_SCOPE_CATALOG_CHANGED/);
});
test('active uncontracted legacy rights block custom scope',()=>{
 const scope=resolveCertifiedCustomScope(scopeInput);
 assert.deepEqual(auditCustomScopeExistingRights(scope,[{entitlementKey:'documents',active:true,validUntil:'infinity'}],now),{permitted:false,unexpectedEntitlementKeys:['documents']});
 assert.equal(auditCustomScopeExistingRights(scope,[{entitlementKey:'documents',active:true,validUntil:'2026-12-08T00:00:00Z'},{entitlementKey:'time_off',active:true,validUntil:'infinity'}],now).permitted,true);
});

test('sandbox evidence is isolated from production and requires its own product',()=>{
 const sandboxProduct='prod_QaFixtureOnly';
 const sandbox={...input,order:{...order,checkoutSessionId:'cs_test_example'},invoice:{...invoice,livemode:false},
  subscription:{...subscription,livemode:false,items:{data:subscription.items.data.map(item=>({...item,price:{...item.price,livemode:false,product:sandboxProduct}}))}}};
 assert.equal(verifyCustomOfferSandboxPaidInvoice(sandbox,sandboxProduct).quantity,40);
 assert.throws(()=>verifyCustomOfferPaidInvoice(sandbox),/CUSTOM_OFFER_PAYMENT_MISMATCH/);
 assert.throws(()=>verifyCustomOfferSandboxPaidInvoice(input,sandboxProduct),/CUSTOM_OFFER_PAYMENT_MISMATCH/);
 assert.throws(()=>verifyCustomOfferSandboxPaidInvoice(sandbox,CUSTOM_OFFER_PRODUCT),/CUSTOM_OFFER_SANDBOX_PRODUCT_INVALID/);
 assert.throws(()=>verifyCustomOfferSandboxPaidInvoice(sandbox,'prod_Wrong'),/CUSTOM_OFFER_PAYMENT_MISMATCH/);
 assert.throws(()=>verifyCustomOfferSandboxPaidInvoice({...sandbox,invoice:{...sandbox.invoice,livemode:true}},sandboxProduct),/CUSTOM_OFFER_PAYMENT_MISMATCH/);
});

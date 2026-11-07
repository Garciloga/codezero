import 'server-only';
import type Stripe from 'stripe';
import {createHash} from 'node:crypto';
import type {CustomerQuoteDetail} from './enterprise-quote-customer-server';
import {assertStripeTestOnly,validateEnterpriseStripeTestPrice,
 type ValidatedTestCheckoutPlan} from './enterprise-stripe-test-proposal.ts';
import {enterpriseQaTestPriceProvisioningEnabled,
 enterpriseQaTestAnnualPriceSpec,requireMissingEnterpriseQaPrice} from './enterprise-qa-test-price-provisioning-policy';

/**
 * Creates a missing PRICE (never a checkout, subscription, product or license)
 * only for a previously verified, owner-approved QA quote. A live key, an
 * unexpected existing price, wrong product or disabled flag fails closed.
 */
export async function provisionEnterpriseStripeTestPrice(args:{
 stripe:Stripe;testSecretKey:string|undefined;organizationId:string;
 quoteId:string;expectedRevision:number;quote:CustomerQuoteDetail;
}):Promise<ValidatedTestCheckoutPlan>{
 const {stripe,testSecretKey,organizationId,quoteId,expectedRevision,quote}=args;
 const env=process.env;
 assertStripeTestOnly(testSecretKey);
 if(!enterpriseQaTestPriceProvisioningEnabled(env))throw Error('TEST_PRICE_NOT_UNIQUE');
 const expires=Date.parse(quote.expiresAt);
 if(quote.organizationId!==organizationId||quote.quoteId!==quoteId||
    quote.revision!==expectedRevision||quote.state!=='owner_approved'||
    quote.amountVerified!==true||!Number.isFinite(expires)||expires<=Date.now())
  throw Error('TEST_PRICE_APPROVAL_REQUIRED');
 const spec=enterpriseQaTestAnnualPriceSpec(quote.request);
 if(spec.annualTotalCents!==quote.annualPrepayCents||spec.seats!==quote.request.seats)
  throw Error('TEST_PRICE_APPROVED_QUOTE_MISMATCH');

 // An existing price with this lookup key must still be validated. If the
 // pricing itself is wrong, do NOT silently replace it or mask the mismatch.
 try{
  return await validateEnterpriseStripeTestPrice({
   stripe,testSecretKey,organizationId,request:quote.request
  });
 }catch(e){
  if(!(e instanceof Error)||e.message!=='TEST_PRICE_NOT_UNIQUE')throw e;
 }

 // The shared validator reports missing and duplicate as the same error.
 // Only an exact, empty Stripe lookup may lead to a new Price.
 const existing=await stripe.prices.list({lookup_keys:[spec.lookupKey],active:true,limit:2});
 requireMissingEnterpriseQaPrice(existing.data.length);

 const productId=env.GARCILOGA_ENTERPRISE_STRIPE_TEST_PRODUCT_ID!;
 const product=await stripe.products.retrieve(productId);
 if(!('active' in product)||!product.active||product.livemode||
    product.metadata?.project!=='garciloga'||
    product.metadata?.environment!=='qa'||
    product.metadata?.scope!=='qa_only'||
    product.metadata?.commercial_status!=='unapproved_proposal'||
    product.metadata?.proposal_version!==spec.proposalVersion)
  throw Error('TEST_PRICE_QA_PRODUCT_INVALID');

 // One catalog price per canonical module combination. Idempotency also
 // covers parallel tenants with the same bundle and amount.
 const idempotencyKey='gc-enterprise-qa-price-'+createHash('sha256')
  .update(productId+':'+spec.lookupKey+':'+spec.annualUnitCents)
  .digest('hex');
 try{
  await stripe.prices.create({
   product:productId,currency:'mxn',unit_amount:spec.annualUnitCents,
   recurring:{interval:'year',interval_count:1,usage_type:'licensed'},
   tax_behavior:'exclusive',lookup_key:spec.lookupKey,
   metadata:{
    project:'garciloga',environment:'qa',scope:'qa_only',
    commercial_status:'unapproved_proposal',
    proposal_version:spec.proposalVersion
   }
  },{idempotencyKey});
 }catch{
  // Stripe can report a conflicting lookup key after another request won a
  // race. Always re-read from Stripe; only an EXACT validated price succeeds.
 }
 return validateEnterpriseStripeTestPrice({
  stripe,testSecretKey,organizationId,request:quote.request
 });
}

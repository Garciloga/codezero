import Stripe from 'stripe';
import {receiveQaWebhook} from '../../../../../lib/commercial/pricing-360-v21-webhook-http.mjs';
import {loadPricingV21QaOrder} from '../../../../../lib/commercial/pricing-360-v21-qa-order-loader';
import {qaReceiptExecutor} from '../../../../../lib/commercial/pricing-360-v21-qa-db-transport.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
// QA-only: no public checkout, receipt writes require dedicated QA opt-in; no entitlement writes.
export async function POST(req:Request){
 return receiveQaWebhook(req,{env:process.env,createStripe:key=>new Stripe(key,{maxNetworkRetries:1,timeout:10000}),loadOrder:loadPricingV21QaOrder,executeCommitted:qaReceiptExecutor(process.env)});
}

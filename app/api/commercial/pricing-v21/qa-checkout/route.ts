import Stripe from 'stripe';
import {companyContext} from '../../../../../lib/company-server';
import {isPlatformInternalOrganization} from '../../../../../lib/platform-internal-server';
import {qaCheckoutStore} from '../../../../../lib/commercial/pricing-360-v21-qa-checkout-store.mjs';
import {createQaCheckoutHttp} from '../../../../../lib/commercial/pricing-360-v21-checkout-http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(req:Request){
 return createQaCheckoutHttp(req,{env:process.env,authorize:async org=>{const ctx=await companyContext(org);if(!ctx?.manager||await isPlatformInternalOrganization(org))return null;return {id:ctx.user.id}},createStripe:key=>new Stripe(key,{maxNetworkRetries:1,timeout:10000}),createStore:qaCheckoutStore,now:Math.floor(Date.now()/1000)});
}

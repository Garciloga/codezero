import {readFileSync} from 'node:fs';
import {buildTestPriceManifest,qaFinancialBoundary,verifyManifestReadback} from '../lib/commercial/pricing-360-financial-preflight.mjs';
import {collectTestPriceReadback} from '../lib/commercial/pricing-360-v21-price-reader.mjs';
if(!qaFinancialBoundary(process.env)){console.error('QA_FINANCIAL_BOUNDARY_REQUIRED');process.exit(2);}
const catalog=JSON.parse(readFileSync(new URL('../lib/commercial/pricing-360-v2.json',import.meta.url),'utf8'));
const manifest=buildTestPriceManifest(catalog);
try{
 const {default:Stripe}=await import('stripe');
 const stripe=new Stripe(process.env.STRIPE_TEST_SECRET_KEY,{maxNetworkRetries:0,timeout:10000});
 const read=await collectTestPriceReadback(manifest,{listPrices:q=>stripe.prices.list(q),retrieveProduct:id=>stripe.products.retrieve(id)});
 const checked=verifyManifestReadback(manifest,read.bindings);
 const result={ok:checked.ok&&read.errors.length===0,verified:checked.verified,expected:6,errors:[...read.errors,...checked.errors],canPurchase:false,liveCharge:false};
 console.log(JSON.stringify(result,null,2));
 if(!result.ok)process.exitCode=1;
}catch{console.error('STRIPE_TEST_READBACK_UNAVAILABLE');process.exitCode=1;}

import Stripe from 'stripe';
import {globallyDisabled} from '../core/flags.ts';
/** Separate opt-in; existing TEST paths and education subscriptions keep their configuration. */
export function liveBillingEnabled(env:Record<string,string|undefined>=process.env){
 const disabled=globallyDisabled(env);
 return !disabled.has('talent.core')&&!disabled.has('talent.billing')&&env.TALENT_ENABLED==='1'&&env.TALENT_LIVE_BILLING_ENABLED==='1'&&env.TALENT_LIVE_SCHEMA_APPROVED==='1.0.0'&&env.TALENT_LIVE_TAX_VERIFIED==='1';
}
export function liveStripe(env:NodeJS.ProcessEnv=process.env){
 if(!liveBillingEnabled(env)||!/^(sk|rk)_live_[A-Za-z0-9]+$/.test(env.STRIPE_SECRET_KEY??''))throw Error('TALENT_LIVE_BILLING_UNAVAILABLE');
 return new Stripe(env.STRIPE_SECRET_KEY!,{maxNetworkRetries:2});
}
export function assertMode(value:{livemode?:boolean},live=false){if(value.livemode!==live)throw Error(live?'TEST_RESOURCE_REJECTED':'LIVE_RESOURCE_REJECTED');}
/** Live checkout is blocked unless Stripe Tax can collect in the initial supported jurisdiction. */
export async function liveTaxReady(stripe:Stripe){
 const [settings,registrations]=await Promise.all([stripe.tax.settings.retrieve(),stripe.tax.registrations.list({status:'active',limit:100})]);
 assertMode(settings,true);
 if(settings.status!=='active'||!registrations.data.some(r=>r.country==='MX'&&r.active_from<=Date.now()/1000&&(!r.expires_at||r.expires_at>Date.now()/1000)))throw Error('TALENT_TAX_REGISTRATION_REQUIRED');
 if(registrations.has_more)throw Error('TALENT_TAX_REGISTRATIONS_REVIEW_REQUIRED');
}

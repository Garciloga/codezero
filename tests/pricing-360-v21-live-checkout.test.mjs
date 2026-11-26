import test from 'node:test';
import assert from 'node:assert/strict';
import {startLiveCheckout,liveCheckoutConfigured,checkoutConsent} from '../lib/commercial/pricing-360-v21-live-checkout.mjs';

const env={VERCEL_ENV:'production',CODEZERO_ENVIRONMENT:'production',
  NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co',NEXT_PUBLIC_APP_URL:'https://garciloga.com',
  GARCILOGA_PRICING_V21_LIVE_WEBHOOK:'1',GARCILOGA_PRICING_V21_LIVE_CHECKOUT:'1',
  GARCILOGA_PRICING_V21_LIVE_TAX_VERIFIED:'1',STRIPE_SECRET_KEY:'rk_live_fixture'};
const id='00000000-0000-4000-8000-000000000001';
const selection={organizationId:id,requestKey:id,plan:'essential',interval:'month',seats:5,consentVersion:checkoutConsent};

test('requires production plus separate checkout, fiscal and webhook flags',async()=>{
  assert.equal(liveCheckoutConfigured(env),true);
  for(const patch of [{VERCEL_ENV:'preview'},{GARCILOGA_PRICING_V21_LIVE_CHECKOUT:'0'},
    {GARCILOGA_PRICING_V21_LIVE_WEBHOOK:'0'},{GARCILOGA_PRICING_V21_LIVE_TAX_VERIFIED:'0'},
    {NEXT_PUBLIC_APP_URL:'https://example.invalid'},{STRIPE_SECRET_KEY:'sk_test_fixture'}]){
    assert.equal(liveCheckoutConfigured({...env,...patch}),false);
    await assert.rejects(()=>startLiveCheckout({env:{...env,...patch},selection}),/V21_CHECKOUT_DISABLED/);
  }
});

test('rejects unsupported plans, altered price and old consent before reservation',async()=>{
  for(const patch of [{plan:'free'},{plan:'enterprise'},{seats:4},{consentVersion:'retired'},{priceId:'price_untrusted'}])
    await assert.rejects(()=>startLiveCheckout({env,selection:{...selection,...patch},actor:{id},now:42}),/V21_INVALID_SELECTION/);
});

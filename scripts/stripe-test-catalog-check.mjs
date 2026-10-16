/**
 * Explicit opt-in, READ ONLY Stripe Test price validation. No customers,
 * subscriptions, checkout sessions, or charges are created.
 * Requires separate STRIPE_TEST_* variables; never falls back to live keys.
 */
import Stripe from 'stripe';
import {stripeTestReadiness,stripeTestCatalogReadiness} from '../lib/stripe-test-readiness.ts';
const configured=stripeTestReadiness(process.env);
if(!configured.ready)throw new Error('STRIPE_TEST_NOT_CONFIGURED: '+configured.reasons.join('; '));
const stripe=new Stripe(process.env.STRIPE_TEST_SECRET_KEY);
const ids=[process.env.STRIPE_TEST_STARTER_PRICE_ID,process.env.STRIPE_TEST_PRO_PRICE_ID];
const prices=await Promise.all(ids.map(id=>stripe.prices.retrieve(id)));
const catalog=stripeTestCatalogReadiness(process.env,prices);
if(!catalog.ready)throw new Error('STRIPE_TEST_PRICE_INVALID: '+catalog.reasons.join('; '));
console.log('STRIPE_TEST_CATALOG_OK active=2 currency=MXN interval=month tax=exclusive livemode=false');

// Adds the fiscal events the tax ledger needs to the existing Garciloga webhook endpoint.
// Dry run by default. Usage:
//   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-webhook-tax-events.mjs --url https://<host>/api/stripe/webhook [--apply]
// A live key additionally requires --live. It only appends events; it never removes any or changes the secret.
import Stripe from 'stripe';
export const TAX_EVENTS=['invoice.finalized','invoice.paid','invoice.payment_failed','invoice.voided','invoice.marked_uncollectible','invoice.updated',
 'credit_note.created','credit_note.updated','credit_note.voided','checkout.session.completed','checkout.session.async_payment_succeeded',
 'charge.refunded','refund.created','refund.updated'];
const args=process.argv.slice(2),flag=f=>args.includes(f),url=args[args.indexOf('--url')+1];
const key=process.env.STRIPE_SECRET_KEY;
if(!key||!/^sk_(test|live)_/.test(key)){console.error('STRIPE_SECRET_KEY (sk_test_ or sk_live_) required');process.exit(2);}
if(key.startsWith('sk_live_')&&!flag('--live')){console.error('Live key: pass --live to confirm');process.exit(2);}
if(!url||!args.includes('--url')){console.error('--url <webhook url> required');process.exit(2);}
const stripe=new Stripe(key);let endpoint=null;
for await(const e of stripe.webhookEndpoints.list({limit:100}))if(e.url===url){endpoint=e;break;}
if(!endpoint){console.error('No webhook endpoint with url',url);process.exit(1);}
if(endpoint.enabled_events.includes('*')){console.log('Endpoint already receives all events; nothing to do.');process.exit(0);}
const missing=TAX_EVENTS.filter(e=>!endpoint.enabled_events.includes(e));
console.log(JSON.stringify({endpoint:endpoint.id,mode:key.startsWith('sk_live_')?'live':'test',missing},null,1));
if(!missing.length||!flag('--apply')){console.log(missing.length?'Dry run: pass --apply to add them.':'Up to date.');process.exit(0);}
const updated=await stripe.webhookEndpoints.update(endpoint.id,{enabled_events:[...endpoint.enabled_events,...missing]});
console.log('Updated',updated.id,'now',updated.enabled_events.length,'events');

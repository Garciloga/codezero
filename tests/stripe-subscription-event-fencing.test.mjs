import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync('app/api/stripe/webhook/route.ts','utf8');

test('subscription lifecycle updates require matching current subscription and active profile',()=>{
 const start=source.indexOf('const notifiedSubscription = event.data.object as Stripe.Subscription;');
 const end=source.indexOf('if (event.type === "invoice.paid"',start);
 assert.ok(start>=0&&end>start);
 const lifecycle=source.slice(start,end);
 assert.match(lifecycle,/query = query\.eq\("stripe_subscription_id", subscription\.id\)\s*\.eq\("status","active"\)\.is\("deleted_at",null\)/);
 const update=lifecycle.indexOf('let query = admin.from("profiles").update(');
 const guard=lifecycle.indexOf('query = query.eq("stripe_subscription_id", subscription.id)',update);
 const execute=lifecycle.indexOf('await query;',guard);
 assert.ok(update>=0 && guard>update && execute>guard);
});

test('cancellation history cannot bind an obsolete subscription solely through its metadata user ID',()=>{
 assert.match(source,/if\(metadataUserId\)target=admin\.from\('profiles'\)\.select\('id'\)\.eq\('id',metadataUserId\)\.eq\('stripe_subscription_id',subscription\.id\)/);
});

test('paid checkout remains the sole path for initially binding a base subscription',()=>{
 const paid=source.indexOf('assertPaidCheckoutActivation(activated,userId,verifiedPlan,subId)');
 const lifecycle=source.indexOf('const notifiedSubscription = event.data.object as Stripe.Subscription;');
 assert.ok(paid>0 && lifecycle>paid);
 assert.match(source,/const verifiedPlan=verifiedCheckoutPlan\(/);
});

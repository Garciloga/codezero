import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync('app/api/stripe/webhook/route.ts','utf8');
const lifecycleStart=source.indexOf('if (\n      event.type === "customer.subscription.created"');
const tutorStart=source.indexOf('if (aiTutor) {',lifecycleStart);
const tutorEnd=source.indexOf('} else if (getPlanFromSubscription(subscription))',tutorStart);
const tutor=source.slice(tutorStart,tutorEnd);

test('a subscription.created/updated/deleted event cannot create an AI Tutor paid binding',()=>{
 assert.ok(lifecycleStart>=0&&tutorStart>lifecycleStart&&tutorEnd>tutorStart);
 assert.doesNotMatch(tutor,/\.upsert\s*\(/,'only paid Checkout creates the initial binding');
 assert.match(tutor,/\.from\("account_addons"\)\.update\(/);
 for(const key of ['user_id','addon_key','stripe_customer_id','stripe_subscription_id'])
  assert.match(tutor,new RegExp('\\.eq\\("'+key+'",\\s*'));
 assert.match(tutor,/if\s*\(addonUserId && customerId\)/);
 assert.match(tutor,/if \(lookupError\) throw lookupError/);
});
test('paid Checkout still binds AI Tutor, while lifecycle updates preserve existing identity fields',()=>{
 const checkout=source.slice(source.indexOf('if (userId && addonKey === "ai_tutor")'),lifecycleStart);
 assert.match(checkout,/const paymentConfirmed = session\.payment_status === "paid"/);
 assert.match(checkout,/if \(subscriptionId && paymentConfirmed\)/);
 assert.match(checkout,/\.from\("account_addons"\)\.upsert\(/);
 assert.doesNotMatch(tutor,/user_id:\s*addonUserId/);
 assert.doesNotMatch(tutor,/stripe_subscription_id:\s*subscription\.id/);
 assert.doesNotMatch(tutor,/stripe_customer_id:\s*customerId/);
});

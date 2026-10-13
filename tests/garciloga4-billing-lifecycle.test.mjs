import test from 'node:test';
import assert from 'node:assert/strict';
import {billingCycle,billingRecoveryDrafts,paidThroughFromVerifiedInvoice,quotaWindowAt,assertBillingSandboxConfig} from '../lib/garciloga4-billing-lifecycle.ts';
import {resolvePersonalBillingAccess} from '../lib/garciloga-billing-policy.ts';
const period={subscriptionId:'sub_Synthetic123',customerId:'cus_Synthetic123',basePriceId:'price_Synthetic123',
 periodStart:'2026-10-19T10:00:00.000Z',periodEnd:'2026-11-19T10:00:00.000Z',invoiceStatus:'paid',latestInvoiceId:'in_Synthetic1'};
const date=x=>Date.parse(x);
const profile={
 role:'student',status:'active',plan_name:'pro',billing_status:'active',
 stripe_subscription_id:'sub_Synthetic123',paid_access_until:period.periodEnd
};
test('F01 exact paid end cuts only premium, not login or historical records',()=>{
 const at=date(period.periodEnd);
 assert.equal(resolvePersonalBillingAccess(profile,at-1).effectivePlan,'pro');
 assert.deepEqual(resolvePersonalBillingAccess(profile,at),{
  effectivePlan:'free',blocked:true,reason:'paid_period_ended'});
});
test('F02 failed renewal never extends period and unpaid status preserves paid remainder',()=>{
 const unpaid={...profile,billing_status:'unpaid'};
 assert.equal(resolvePersonalBillingAccess(unpaid,date(period.periodEnd)-1).effectivePlan,'pro');
 assert.equal(resolvePersonalBillingAccess(unpaid,date(period.periodEnd)).effectivePlan,'free');
 assert.equal(paidThroughFromVerifiedInvoice({...period,invoiceStatus:'open'}),null);
 assert.equal(paidThroughFromVerifiedInvoice({...period,invoiceStatus:'paid',latestInvoiceId:null}),null);
});
test('F03 successful verified payment revives premium; no unpaid fake revival',()=>{
 const expired={...profile,paid_access_until:period.periodStart};
 assert.equal(resolvePersonalBillingAccess(expired,date('2026-10-20T10:00:00.000Z')).blocked,true);
 const second={...period,periodStart:period.periodEnd,periodEnd:'2026-12-19T10:00:00.000Z',latestInvoiceId:'in_Synthetic2'};
 const through=paidThroughFromVerifiedInvoice(second);
 assert.equal(through,second.periodEnd);
 assert.equal(resolvePersonalBillingAccess({...expired,billing_status:'active',paid_access_until:through},date('2026-11-25T00:00:00.000Z')).blocked,false);
});
test('F07 quota reset follows exact anchor, not calendar month',()=>{
 const atEnd=date(period.periodEnd),beforeMidnight=date('2026-11-01T00:00:00.000Z');
 assert.equal(quotaWindowAt(period,beforeMidnight).active,true);
 assert.equal(quotaWindowAt(period,atEnd).active,false);
 const renewed={...period,periodStart:period.periodEnd,periodEnd:'2026-12-19T10:00:00.000Z'};
 assert.notEqual(quotaWindowAt(period,beforeMidnight).key,quotaWindowAt(renewed,atEnd).key);
 assert.equal(quotaWindowAt(renewed,atEnd).active,true);
});
test('F07 annual period preserves 365-day window without monthly reset assumption',()=>{
 const annual={...period,periodEnd:'2027-10-19T10:00:00.000Z'};
 assert.equal(billingCycle(annual).endMs-billingCycle(annual).startMs,365*86400000);
 assert.equal(quotaWindowAt(annual,date('2027-06-01T00:00:00.000Z')).active,true);
});
test('F03 drafts have stable dedup keys; no emails or contacts',()=>{
 const before=date('2026-11-13T12:00:00.000Z');
 const reminders=billingRecoveryDrafts(period,'active',before);
 assert.equal(reminders.length,1);
 assert.ok(reminders.every(x=>x.channel==='in_app'));
 assert.deepEqual(reminders,billingRecoveryDrafts(period,'active',before));
 const failed=billingRecoveryDrafts(period,'past_due',before);
 assert.equal(failed.length,1);
 assert.equal(failed[0].kind,'payment_retry');
 assert.equal(billingRecoveryDrafts(period,'unpaid',before)[0].kind,'payment_retry');
 const expired=billingRecoveryDrafts(period,'past_due',date(period.periodEnd));
 assert.ok(expired.some(x=>x.kind==='expired'));
});
test('F09 and F10 reject any live key or production database in Stripe Test sandbox',()=>{
 // Deliberately synthetic string fragments; there are no usable API secrets
 // in source files, including apparently valid fixture credentials.
 const fixture=(...parts)=>parts.join("_");
 const safe={GARCILOGA_BILLING_SANDBOX:'1',
 STRIPE_TEST_SECRET_KEY:fixture("sk","test","fixture"),
 STRIPE_TEST_PUBLISHABLE_KEY:fixture("pk","test","fixture"),
 STRIPE_TEST_WEBHOOK_SECRET:fixture("whsec","synthetic"),
 SUPABASE_URL:'http://127.0.0.1:54321'};
 assert.equal(assertBillingSandboxConfig(safe),true);
 assert.throws(()=>assertBillingSandboxConfig({...safe,STRIPE_SECRET_KEY:fixture("sk","live","FAKE")}),/LIVE_KEYS_NOT_ALLOWED/);
 assert.throws(()=>assertBillingSandboxConfig({...safe,STRIPE_TEST_SECRET_KEY:fixture("sk","live","BAD")}),/STRIPE_TEST_KEYS_REQUIRED/);
 assert.throws(()=>assertBillingSandboxConfig({...safe,SUPABASE_URL:'https://production.supabase.co'}),/ISOLATED_SUPABASE_REQUIRED/);
 assert.equal(assertBillingSandboxConfig({...safe,STRIPE_SECRET_KEY:safe.STRIPE_TEST_SECRET_KEY,
   STRIPE_WEBHOOK_SECRET:safe.STRIPE_TEST_WEBHOOK_SECRET,
   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:safe.STRIPE_TEST_PUBLISHABLE_KEY}),true);
 assert.throws(()=>assertBillingSandboxConfig({...safe,STRIPE_WEBHOOK_SECRET:fixture("whsec","other")}),/LIVE_KEYS_NOT_ALLOWED/);
 assert.throws(()=>assertBillingSandboxConfig({...safe,NEXT_PUBLIC_SUPABASE_URL:"https://unrelated.supabase.co"}),/FRONTEND_SUPABASE_ORIGIN_MISMATCH/);
 assert.throws(()=>assertBillingSandboxConfig({...safe,SUPABASE_URL:"https://prod.supabase.co/path/localhost"}),/ISOLATED_SUPABASE_REQUIRED/);
 assert.throws(()=>assertBillingSandboxConfig({...safe,SUPABASE_URL:"https://prod.supabase.co",
    GARCILOGA_ISOLATED_SUPABASE_APPROVED:"1",GARCILOGA_ISOLATED_SUPABASE_URL:"https://prod.supabase.co",
    GARCILOGA_PRODUCTION_SUPABASE_URL:"https://prod.supabase.co"}),/ISOLATED_SUPABASE_REQUIRED/);
 // Loopback is only safe when it is the exact disposable Supabase API port.
 for(const unsafe of [
   'http://127.0.0.1:3000','http://localhost:54322',
   'http://127.0.0.1:54321/other',
   'http://127.0.0.1:54321?debug=true',
   'https://127.0.0.1:54321/'
 ]){
   assert.throws(()=>assertBillingSandboxConfig({...safe,SUPABASE_URL:unsafe}),
     /ISOLATED_SUPABASE_REQUIRED/,unsafe);
 }
 const credentialedLocal=new URL('http://127.0.0.1:54321/');
 credentialedLocal.username='synthetic';
 credentialedLocal.password='placeholder';
 assert.throws(()=>assertBillingSandboxConfig({...safe,SUPABASE_URL:credentialedLocal.href}),
   /ISOLATED_SUPABASE_REQUIRED/);
 assert.equal(assertBillingSandboxConfig({...safe,SUPABASE_URL:'http://localhost:54321'}),true);
 assert.throws(()=>assertBillingSandboxConfig({...safe,
   NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321/alternate'}),
   /FRONTEND_SUPABASE_ORIGIN_MISMATCH/);
 const remote={...safe,SUPABASE_URL:'https://sandbox.example.invalid',
   GARCILOGA_ISOLATED_SUPABASE_APPROVED:'1',
   GARCILOGA_ISOLATED_SUPABASE_URL:'https://sandbox.example.invalid',
   GARCILOGA_PRODUCTION_SUPABASE_URL:'https://production.example.invalid'};
 assert.equal(assertBillingSandboxConfig(remote),true);
 // Missing or forged production references are never authorization for a
 // remote QA endpoint, even if the QA allowlist and Stripe Test keys match.
 for(const productionReference of [undefined,"", "not-a-url",
   "http://production.example.invalid",
   "https://production.example.invalid/other",
   "https://127.0.0.1:54321"]){
   assert.throws(()=>assertBillingSandboxConfig({...remote,
     GARCILOGA_PRODUCTION_SUPABASE_URL:productionReference}),
     /ISOLATED_SUPABASE_REQUIRED/,String(productionReference));
 }

 for(const unsafe of [
   'http://sandbox.example.invalid',
   'https://sandbox.example.invalid/tenant',
   'https://sandbox.example.invalid?token=secret',
   'https://sandbox.example.invalid/#unsafe'
 ]){
   assert.throws(()=>assertBillingSandboxConfig({...remote,SUPABASE_URL:unsafe}),
     /ISOLATED_SUPABASE_REQUIRED/,unsafe);
 }
 const credentialedRemote=new URL(remote.SUPABASE_URL);
 credentialedRemote.username='synthetic';
 credentialedRemote.password='placeholder';
 assert.throws(()=>assertBillingSandboxConfig({...remote,SUPABASE_URL:credentialedRemote.href}),
   /ISOLATED_SUPABASE_REQUIRED/);
 assert.throws(()=>assertBillingSandboxConfig({...remote,
   GARCILOGA_PRODUCTION_SUPABASE_URL:'https://sandbox.example.invalid'}),
   /ISOLATED_SUPABASE_REQUIRED/);
 assert.throws(()=>assertBillingSandboxConfig({...safe,GARCILOGA_BILLING_SANDBOX:'0'}),/BILLING_SANDBOX_OFF/);
});
test('malformed or impossible periods and invoices fail closed',()=>{
 assert.throws(()=>billingCycle({...period,periodEnd:period.periodStart}),/INVALID_SUBSCRIPTION_PERIOD/);
 assert.throws(()=>billingCycle({...period,periodEnd:'2050-01-01T00:00:00.000Z'}),/INVALID_SUBSCRIPTION_PERIOD/);
 assert.throws(()=>billingCycle({...period,subscriptionId:'not_a_subscription'}),/INVALID_STRIPE_IDENTIFIERS/);
 assert.equal(paidThroughFromVerifiedInvoice({...period,invoiceStatus:'uncollectible'}),null);
});
test('F02 owner/admin and manual grants survive payment policy without impersonation',()=>{
 assert.equal(resolvePersonalBillingAccess({...profile,role:'owner',billing_status:'unpaid',paid_access_until:period.periodStart},date(period.periodEnd)).blocked,false);
 assert.equal(resolvePersonalBillingAccess({...profile,stripe_subscription_id:null,billing_status:null},date(period.periodEnd)).effectivePlan,'pro');
 assert.equal(resolvePersonalBillingAccess({...profile,role:'student',billing_status:'paused'},date(period.periodStart)).blocked,true);
});

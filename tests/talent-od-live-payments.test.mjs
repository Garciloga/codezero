import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const includes=(src,part)=>assert.ok(src.includes(part),'Missing contract: '+part);

test('Live and Test Checkout can never cross execution environments',()=>{
 const live=read('app/api/talent/on-demand/payments/live/checkout/route.ts');
 const testRoute=read('app/api/talent/on-demand/payments/checkout/route.ts');
 for(const value of ["process.env.VERCEL_ENV==='production'",
  "TALENT_OD_STRIPE_LIVE_ENABLED==='1'",
  "TALENT_OD_LIVE_LEGAL_APPROVED==='1'",
  "TALENT_OD_LIVE_FINANCE_APPROVED==='1'",
  "TALENT_OD_LIVE_TAX_APPROVED==='1'",
  "new Stripe(key", "await liveTaxReady(stripe)", "stripe_mode:'live'",
  "row.stripe_mode!=='live'","checkout.livemode!==true",
  "checkout.id.startsWith('cs_live_')",
  "family:'garciloga_talent_ondemand_live'"] )includes(live,value);
 for(const value of ["process.env.VERCEL_ENV!=='production'",
  "TALENT_OD_STRIPE_TEST_ENABLED==='1'","testStripe()",
  "checkout.id.startsWith('cs_test_')"])includes(testRoute,value);
 assert.ok(!testRoute.includes('sk_live')&&!testRoute.includes('liveStripe('));
});

test('Live webhook verifies signature, mode, quote ledger and Stripe Tax',()=>{
 const code=read('app/api/talent/on-demand/payments/live/webhook/route.ts');
 for(const value of ["TALENT_OD_STRIPE_LIVE_WEBHOOK_SECRET",
  "stripe.webhooks.constructEvent(payload,signature,secret)",
  "if(!event.livemode)","session.livemode!==true",
  "session.payment_status!=='paid'",
  "session.automatic_tax?.status!=='complete'",
  "session.total_details?.amount_tax",
  "session.amount_total", "session.amount_subtotal",
  "session.id.startsWith('cs_live_')",
  "garciloga_talent_ondemand_live",
  ".eq('stripe_mode','live')",
  "talent_od_commit_live_payment_v1"
 ])includes(code,value);
 assert.ok(!code.includes('talent_od_commit_test_payment_v2'));
});

test('database segregates Test and Live confirmation atomically',()=>{
 const sql=read('supabase/migrations/20261104124000_talent_od_live_mode_separation.sql');
 for(const value of ["stripe_mode text not null default 'test'",
   "stripe_mode='test' and stripe_checkout_id like 'cs_test_%'",
   "stripe_mode='live' and stripe_checkout_id like 'cs_live_%'",
   "row_payment.stripe_mode<>'test'",
   "row_payment.stripe_mode<>'live'",
   "public.talent_od_commit_live_payment_v1",
   "TALENT_OD_STRIPE_TAX_MISMATCH","TALENT_OD_REPLAY_AMOUNT_MISMATCH",
   "grant execute on function public.talent_od_commit_live_payment_v1",
   "stripe_live_payment_verified"])includes(sql,value);
 for(const role of ['public,anon,authenticated'])includes(sql,'revoke all on function public.talent_od_commit_live_payment_v1');
});

test('client cannot see Live payment until every gate and runtime key is present',()=>{
 const api=read('app/api/talent/on-demand/route.ts');
 const ui=read('app/talent/on-demand/portal/portal.tsx');
 includes(api,"process.env.VERCEL_ENV==='production'");
 includes(api,"process.env.STRIPE_SECRET_KEY??''");
 includes(api,"process.env.TALENT_OD_STRIPE_LIVE_WEBHOOK_SECRET??''");
 includes(api,"paymentMode:mode");
 includes(ui,"data.paymentMode==='live'");
 includes(ui,"json.mode!==mode");
 includes(ui,"/api/talent/on-demand/payments/live/checkout");
 assert.ok(!api.includes("process.env.VERCEL_ENV==='production'?'live':'test'"));
});

test('unrelated Stripe checkout events are acknowledged and not marked as Talent',()=>{
 for(const p of [
  'app/api/talent/on-demand/payments/live/webhook/route.ts',
  'app/api/talent/on-demand/payments/webhook/route.ts'
 ]){
  const s=read(p);
  includes(s,'if(session.metadata?.family!==');
  includes(s,'return Response.json({ignored:true}');
 }
});
test('HeadHunting remains available while paid intake is hidden until verified billing',()=>{
 const api=read('app/api/talent/on-demand/route.ts');
 const ui=read('app/talent/on-demand/portal/portal.tsx');
 const page=read('app/talent/on-demand/page.tsx');
 includes(api,"service==='talent_per_use'&&paymentMode()==='none'");
 includes(api,"PAID_SERVICE_NOT_ENABLED");
 includes(ui,"data.paymentMode!=='none'");
 includes(page,"{paidAvailable&&");
});

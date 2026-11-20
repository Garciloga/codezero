import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateCheckoutRequest,checkoutSessionParams,entitlementsForGarciloga360,garciloga360TestCheckoutEnabled,GARCILOGA_360_CHECKOUT_SCOPE} from '../lib/plan-360-checkout.ts';
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ORG='11111111-1111-4111-8111-111111111111',ACT='22222222-2222-4222-8222-222222222222',KEY='33333333-3333-4333-8333-333333333333';
const req=(o={})=>({organizationId:ORG,actorId:ACT,requestKey:KEY,plan:'core',billing:'annual',seats:5,appUrl:'https://garciloga.com/',...o});

test('flag requires opt-in and a test key',()=>{
 assert.equal(garciloga360TestCheckoutEnabled({}),false);
 assert.equal(garciloga360TestCheckoutEnabled({GARCILOGA_360_TEST_CHECKOUT:'1',STRIPE_TEST_SECRET_KEY:'sk_live_x'}),false);
 assert.equal(garciloga360TestCheckoutEnabled({GARCILOGA_360_TEST_CHECKOUT:'1',STRIPE_TEST_SECRET_KEY:'sk_test_x'}),true);
});
test('validation: plan, seats minimum, ids, origin, duplicates',()=>{
 assert.deepEqual(validateCheckoutRequest(req(),null),{lookupKey:'gc360_core_year',quantity:5});
 assert.equal(validateCheckoutRequest(req({billing:'monthly',plan:'growth',seats:12}),null).lookupKey,'gc360_growth_month');
 for(const [o,e] of [[{seats:4},'SEATS_BELOW_MINIMUM'],[{plan:'company_free'},'PLAN_NOT_PURCHASABLE'],[{plan:'personal_aprende'},'PLAN_NOT_PURCHASABLE'],
  [{organizationId:'x'},'INVALID_IDENTIFIERS'],[{appUrl:'http://evil.example/'},'UNSAFE_ORIGIN'],[{appUrl:'https://garciloga.com/x'},'UNSAFE_ORIGIN'],[{billing:'weekly'},'INVALID_BILLING']])
  assert.throws(()=>validateCheckoutRequest(req(o),null),new RegExp(e));
 assert.throws(()=>validateCheckoutRequest(req(),{plan:'core',billing:'annual',seats:5,status:'active'}),/ALREADY_ACTIVE/);
 assert.throws(()=>validateCheckoutRequest(req({seats:8}),{plan:'core',billing:'annual',seats:5,status:'active'}),/USE_PLAN_CHANGE_FLOW/);
 assert.throws(()=>validateCheckoutRequest(req({plan:'growth'}),{plan:'core',billing:'annual',seats:5,status:'trialing'}),/USE_PLAN_CHANGE_FLOW/);
 assert.ok(validateCheckoutRequest(req(),{plan:'core',billing:'annual',seats:5,status:'canceled'}));
});
test('session params: subscription, per-seat quantity, metadata, idempotency, safe return URLs',()=>{
 const {params,options}=checkoutSessionParams(req({seats:7}),'price_test_1',7);
 assert.equal(params.mode,'subscription');assert.deepEqual(params.line_items,[{price:'price_test_1',quantity:7}]);
 assert.equal(params.metadata.scope,GARCILOGA_360_CHECKOUT_SCOPE);assert.equal(params.metadata.approval_ref,'OWNER-APPROVAL-2026-11-20');
 assert.deepEqual(params.subscription_data.metadata,params.metadata);
 assert.equal(options.idempotencyKey,'gc360-test-session-'+KEY);
 assert.equal(params.success_url,`https://garciloga.com/teams/${ORG}/mi-plan?garciloga360_test=processing`);
});
test('entitlement mapping: test-only, scoped, active and unexpired',()=>{
 const sub=(o={})=>({status:'active',livemode:false,metadata:{scope:GARCILOGA_360_CHECKOUT_SCOPE,garciloga_360_plan:'workforce'},quantity:9,periodEnd:2000,...o});
 const ok=entitlementsForGarciloga360(sub(),1000);
 assert.equal(ok.grant,true);assert.equal(ok.entitlementKey,'plan360_workforce');assert.equal(ok.seatLimit,9);assert.ok(ok.modules.includes('clockin'));
 assert.equal(entitlementsForGarciloga360(sub({livemode:true}),1000).reason,'LIVE_NOT_ALLOWED');
 assert.equal(entitlementsForGarciloga360(sub({metadata:{scope:'other'}}),1000).reason,'FOREIGN_SUBSCRIPTION');
 assert.equal(entitlementsForGarciloga360(sub({status:'past_due'}),1000).reason,'NOT_ACTIVE');
 assert.equal(entitlementsForGarciloga360(sub(),3000).reason,'NOT_ACTIVE');
});
test('server: owner/admin only, live abort, no DB writes, no entitlements; UI only behind flag',()=>{
 const s=src('lib/plan-360-checkout-server.ts');
 assert.match(s,/if \(!ctx \|\| !ctx\.manager\) throw Error\('FORBIDDEN'\)/);
 assert.match(s,/balance\.retrieve\(\)\)\.livemode !== false/);
 assert.match(s,/grantsEntitlements: false as const/);
 assert.doesNotMatch(s,/\.insert\(|\.upsert\(|\.update\(|createAdminSupabase|service_role|sk_live/);
 const page=src('app/teams/[organizationId]/mi-plan/page.tsx');
 assert.match(page,/garciloga360TestCheckoutEnabled\(process\.env\)&&<Garciloga360TestCheckout/);
 assert.ok(page.indexOf('<Garciloga360TestCheckout')>page.indexOf('if(!ctx.manager)return <MemberPlanView'),'members never reach the checkout');
 assert.match(src('app/teams/[organizationId]/mi-plan/garciloga360-test-checkout.tsx'),/no se cobra dinero real/);
});

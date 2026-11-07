import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertEnterpriseLiveSkuCertified} from '../lib/enterprise-live-sku-certification-policy.ts';

const sku='gc_enterprise_modular_v1_enterprise_custom_none_year';
const price='price_1UYmmW2M1CexOW4yzKhrUvIM';
const owner='a0b1c2d3-e4f5-49a8-b7c6-123456789012';
const good={
 sku_key:sku,stripe_price_id:price,certified:true,
 certification_version:'owner-certified-v1',
 certified_by:owner,certified_at:'2026-11-06T20:00:00.000Z',
 entitlement_keys:['workforce_clockin','workforce_timecards']
};
const expected={skuKey:sku,priceId:price};
const rejects=(row,reason)=>assert.throws(
 ()=>assertEnterpriseLiveSkuCertified(row,expected),
 e=>e instanceof Error&&e.message===reason
);

test('uncertified, absent or changed SKU never permits live Checkout',()=>{
 rejects(null,'ENTERPRISE_SKU_RIGHTS_UNCERTIFIED');
 rejects({...good,certified:false},'ENTERPRISE_SKU_RIGHTS_UNCERTIFIED');
 rejects({...good,sku_key:'other'},'ENTERPRISE_SKU_RIGHTS_UNCERTIFIED');
 rejects({...good,stripe_price_id:'price_wrong'},'ENTERPRISE_SKU_RIGHTS_UNCERTIFIED');
 rejects({...good,certified_by:null},'ENTERPRISE_SKU_RIGHTS_UNCERTIFIED');
 rejects({...good,certification_version:''},'ENTERPRISE_SKU_RIGHTS_UNCERTIFIED');
 rejects({...good,certified_at:'unparseable'},'ENTERPRISE_SKU_RIGHTS_UNCERTIFIED');
});
test('empty, duplicated, unsupported or excessive rights are rejected before payment',()=>{
 rejects({...good,entitlement_keys:[]},'ENTERPRISE_SKU_RIGHTS_INVALID');
 rejects({...good,entitlement_keys:['workforce_clockin','workforce_clockin']},'ENTERPRISE_SKU_RIGHTS_INVALID');
 rejects({...good,entitlement_keys:['invalid.right']},'ENTERPRISE_SKU_RIGHTS_INVALID');
 rejects({...good,entitlement_keys:Array.from({length:25},(_,i)=>'valid_key_'+i)},'ENTERPRISE_SKU_RIGHTS_INVALID');
});
test('only exact certified rights pass the pure policy',()=>{
 assert.deepEqual(assertEnterpriseLiveSkuCertified(good,expected),{
  certifiedBy:owner,entitlementKeys:good.entitlement_keys
 });
});
test('Checkout verifies live Stripe price and owner-certified SKU before creating session',()=>{
 const src=readFileSync(new URL('../lib/enterprise-live-checkout-server.ts',import.meta.url),'utf8');
 const priceCheck=src.indexOf('await requireLivePrice(args.stripe,selection);');
 const certCheck=src.indexOf('await requireCertifiedEnterpriseSku(args.admin,selection);');
 const session=src.indexOf('args.stripe.checkout.sessions.create(');
 assert.ok(priceCheck>0&&certCheck>priceCheck&&session>certCheck);
 assert.match(src,/\.from\('enterprise_live_sku_certifications'\)/);
 assert.match(src,/\.from\('platform_internal_organizations'\)/);
 assert.match(src,/\.eq\('internal_key','garciloga_platform'\)/);
 assert.match(src,/\.eq\('enabled',true\)/);
});

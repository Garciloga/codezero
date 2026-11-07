import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('company storefront does not expose a payment action unless a SKU is certified',()=>{
 const page=read('app/teams/[organizationId]/mi-plan/page.tsx');
 const component=read('app/teams/[organizationId]/mi-plan/enterprise-checkout-picker.tsx');
 const server=read('lib/enterprise-live-storefront-server.ts');
 assert.match(server,/if\(!enterpriseLiveCheckoutGate\(\)\)return \[\]/);
 assert.match(server,/\.eq\('certified',true\)/);
 assert.match(server,/assertEnterpriseLiveSkuCertified\(row\?\?null/);
 assert.match(page,/const offers=internal\?\[\]:await certifiedEnterpriseOffers\(\)/);
 assert.match(page,/offers\.length>0&&<EnterpriseCheckoutPicker/);
 assert.match(component,/window\.crypto\.randomUUID\(\)/);
 assert.match(component,/terms_accepted:true/);
 assert.match(component,/seats<5\|\|seats>1000/);
 assert.match(component,/target\.hostname!=='checkout\.stripe\.com'/);
 assert.match(component,/window\.location\.assign/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('enterprise module checkout requires explicit legal acceptance on both client and server',()=>{
 const ui=read('app/teams/[organizationId]/ampliar/modules-checkout.tsx');
 const route=read('app/api/commercial/checkout/route.ts');
 const server=read('lib/commercial-billing-server.ts');
 assert.match(ui,/const \[termsAccepted,setTermsAccepted\]=useState\(false\)/);
 assert.match(ui,/<Checkbox[^>]*isSelected=\{termsAccepted\} onChange=\{e=>setTermsAccepted\(e\)\}/); // Checkbox de app/ui: misma aceptación explícita
 assert.match(ui,/href="\/terms"/);
 assert.match(ui,/href="\/refunds"/);
 assert.match(ui,/PUBLIC_TERMS_VERSION/);
 assert.match(ui,/\{organizationId,selection,termsAccepted\}/);
 assert.match(route,/body\?\.termsAccepted !== true/);
 assert.match(route,/TERMS_ACCEPTANCE_REQUIRED/);
 assert.match(route,/termsAccepted: true/);
 assert.match(server,/if \(o\.termsAccepted !== true\) throw Error\("TERMS_ACCEPTANCE_REQUIRED"\)/);
 assert.match(server,/terms_version: PUBLIC_TERMS_VERSION/);
 assert.match(server,/terms_acceptance_confirmed_at: new Date\(\)\.toISOString\(\)/);
 assert.match(server,/subscription_data: \{ metadata \}, metadata/);
});

test('modular subscription change preserves a free preview and requires new acceptance at confirmation',()=>{
 const ui=read('app/teams/[organizationId]/ampliar/modules-checkout.tsx');
 const change=read('app/api/commercial/change/route.ts');
 const server=read('lib/commercial-billing-server.ts');
 assert.match(ui,/\{organizationId,target,confirm:preview!==null,termsAccepted\}/);
 assert.match(ui,/setPreview\(\{amountDueNowCents:result\.amountDueNowCents,currency:result\.currency\?\?'mxn'\}\);\s*setTermsAccepted\(false\)/);
 assert.match(ui,/setPreview\(null\);setTermsAccepted\(false\);setSelected/);
 assert.match(change,/body\?\.confirm === true && body\?\.termsAccepted !== true/);
 assert.match(change,/target, apply: body\?\.confirm === true, termsAccepted: body\?\.termsAccepted === true/);
 assert.match(server,/if \(o\.apply && o\.termsAccepted !== true\) throw Error\("TERMS_ACCEPTANCE_REQUIRED"\)/);
 assert.match(server,/if \(!o\.apply\) return \{ ops, amountDueNowCents:/);
});

test('commercial Stripe live gating remains enforced and no silent activation occurs',()=>{
 const server=read('lib/commercial-billing-server.ts');
 const route=read('app/api/commercial/checkout/route.ts');
 assert.match(server,/assertCommercialStripeMode\(env\.STRIPE_SECRET_KEY, env\)/);
 assert.match(server,/if\(await isPlatformInternalOrganization\(o\.org\)\)throw Error\("INTERNAL_ORG_NO_CHARGE"\)/);
 assert.match(server,/payment_behavior: "pending_if_incomplete"/);
 assert.match(route,/commercialActor\(req, body\?\.organizationId, true, true\)/);
});

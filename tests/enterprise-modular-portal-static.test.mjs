import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const page=read('app/teams/[organizationId]/cotizador-modular/page.tsx');
const client=read('app/teams/[organizationId]/cotizador-modular/quote-client.tsx');
const css=read('app/teams/[organizationId]/cotizador-modular/quote.module.css');
const plan=read('app/teams/[organizationId]/mi-plan/page.tsx');

test('quote portal is company-manager scoped and private, with internal-org charge exemption',()=>{
 assert.match(page,/companyContext\(organizationId\)/);
 assert.match(page,/!ctx\|\|!ctx\.manager/);
 assert.match(page,/isPlatformInternalOrganization\(organizationId\)/);
 assert.match(page,/index:false/);
 assert.match(page,/Organización interna de Garciloga/);
 assert.match(page,/no requiere una cotización comercial/);
});
test('quote portal uses only draft proposal calculation and no billing mutations',()=>{
 assert.match(client,/quoteEnterpriseProposal\(/);
 assert.match(client,/ENTERPRISE_BASE_PLANS/);
 assert.match(client,/ENTERPRISE_BUNDLES/);
 assert.match(client,/ENTERPRISE_MODULES/);
 assert.match(client,/Propuesta no aprobada para venta/);
 assert.match(client,/customerActionsEnabled&&<CustomerQuoteControls/);
 assert.match(page,/testCheckoutEnabled=\{enterpriseStripeTestCheckoutEnabled\(\)\}/);
 assert.match(client,/fetch\('\/api\/enterprise-modular\/quote-preview'/);
 assert.doesNotMatch(client,/stripe\.checkout|checkout\.sessions|new Stripe\(|STRIPE_SECRET_KEY|STRIPE_TEST_SECRET_KEY|createAdminSupabase|service_role|\.insert\(|\.upsert\(|\.update\(/i);
 assert.doesNotMatch(page,/stripe\.checkout|checkout\.sessions|new Stripe\(|STRIPE_SECRET_KEY|STRIPE_TEST_SECRET_KEY|createAdminSupabase|service_role|\.insert\(|\.upsert\(|\.update\(/i);
});
test('portal is linked from current plan and uses responsive contrast-aware styles',()=>{
 assert.match(plan,/cotizador-modular/);
 assert.match(css,/@media\(max-width:980px\)/);
 assert.match(css,/@media\(max-width:640px\)/);
 assert.match(css,/@media\(forced-colors:active\)/);
 assert.match(css,/var\(--vivo-text\)/);
 assert.match(client,/aria-pressed/);
 assert.match(client,/<Checkbox key=\{m\.key\} className=\{styles\.module\} isSelected=\{checked\}/); // Checkbox de app/ui por módulo
});

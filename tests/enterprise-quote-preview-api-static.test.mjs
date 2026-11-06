import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const api=read('app/api/enterprise-modular/quote-preview/route.ts');
const page=read('app/teams/[organizationId]/cotizador-modular/page.tsx');
const client=read('app/teams/[organizationId]/cotizador-modular/quote-client.tsx');

test('quote preview route authenticates tenant and role, rejects internal organization',()=>{
 assert.match(api,/trustedWorkspaceMutation\(/);
 assert.match(api,/boundedForm\(req,4096\)/);
 assert.match(api,/isUuid\(organizationId\)/);
 assert.match(api,/companyContext\(organizationId\)/);
 assert.match(api,/!ctx\|\|!ctx\.manager/);
 assert.match(api,/isPlatformInternalOrganization\(organizationId\)/);
 assert.match(api,/consumeRateLimit\(/);
 assert.match(api,/RATE_LIMIT_UNAVAILABLE/);
});
test('quote preview fails closed on unknown catalog and does not mutate finances',()=>{
 assert.match(api,/ENTERPRISE_BASE_PLANS\.some/);
 assert.match(api,/ENTERPRISE_BUNDLES\.some/);
 assert.match(api,/ENTERPRISE_MODULES\.some/);
 assert.match(api,/new Set\(modules\)\.size!==modules\.length/);
 assert.match(api,/quoteEnterpriseProposal\(/);
 assert.match(api,/canPurchase:false/);
 assert.match(api,/persisted:false/);
 assert.match(api,/grantsEntitlements:false/);
 assert.match(api,/no-store/);
 assert.doesNotMatch(api,/\.insert\(|\.upsert\(|\.update\(|stripe\.|createAdminSupabase|subscriptions\.create|checkout\.sessions/i);
});
test('portal only sends a preview from a manager-scoped page',()=>{
 assert.match(page,/ModularQuoteClient organizationId=\{organizationId\}/);
 assert.match(client,/quote-preview/);
 assert.match(client,/Verificar simulación/);
 assert.match(client,/credentials:'same-origin'/);
 assert.match(client,/canPurchase===false/);
 assert.doesNotMatch(client,/stripe\.checkout|subscriptions\.create|createAdminSupabase/);
});

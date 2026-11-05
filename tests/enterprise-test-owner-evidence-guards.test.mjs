import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const service=read('lib/enterprise-test-owner-evidence-server.ts');
const page=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');

test('commercial owner can only review signed TEST evidence within sandbox',()=>{
 assert.match(service,/import 'server-only'/);
 assert.match(service,/enterpriseQuoteReviewEnabled\(env\)/);
 assert.match(service,/GARCILOGA_ENTERPRISE_TEST_EVIDENCE_READ==='1'/);
 assert.match(service,/reviewOwnerDetail\(quoteId\)/);
 assert.match(service,/detail\.quote\.organizationId!==organizationId/);
 assert.match(service,/\.eq\('organization_id',organizationId\)/);
 assert.match(service,/\.eq\('quote_id',quoteId\)/);
 assert.match(service,/\.limit\(26\)/);
 assert.doesNotMatch(service,/\.update\(|\.insert\(|\.upsert\(|stripe\.checkout\.sessions\.create|STRIPE_TEST_SECRET_KEY/);
});
test('owner dossier never treats TEST payment as real subscription activation',()=>{
 assert.match(page,/enterpriseOwnerTestEvidenceEnabled\(\)/);
 assert.match(page,/readEnterpriseOwnerTestEvidence\(quoteId,detail\.quote\.organizationId\)/);
 assert.match(page,/Factura pagada · TEST/);
 assert.match(page,/no cobra dinero real ni activa licencias/);
 assert.match(page,/evidenceFailed/);
 assert.doesNotMatch(page,/STRIPE_SECRET_KEY|checkout\.sessions\.create|has_module_access|commercial_apply_stripe_item/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const load=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const service=load('lib/enterprise-quote-owner-review-server.ts');
const list=load('app/admin/direccion/cotizaciones/page.tsx');
const detail=load('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
const css=load('app/admin/direccion/cotizaciones/cotizaciones.module.css');
const admin=load('app/admin/direccion/page.tsx');

test('review repository only executes behind verified platform-owner identity',()=>{
 assert.match(service,/import 'server-only'/);
 assert.match(service,/supportSession\(\)/);
 assert.match(service,/workspaceUser\(\)/);
 assert.match(service,/session\.profile\.role!=='owner'/);
 assert.match(service,/requireOwner\(session\.user\.id\)/);
 assert.match(service,/platformInternalOrganizationForOwner\(session\.user\.id\)/);
 assert.match(service,/workspaceSandboxEnabled\(env\)/);
 assert.match(service,/GARCILOGA_ENTERPRISE_QUOTES_SCHEMA_VERIFIED/);
 assert.match(service,/GARCILOGA_ENTERPRISE_QUOTE_OWNER_REVIEW/);
});
test('owner list and history are bounded and read only',()=>{
 assert.match(service,/\.limit\(26\)/);
 assert.match(service,/\.slice\(0,25\)/);
 assert.match(service,/\.eq\('quote_id',quoteId\)\.eq\('organization_id',head\.organization_id\)/);
 assert.match(service,/\.eq\('revision',head\.current_revision\)/);
 assert.match(service,/quoteEnterpriseProposal\(/);
 assert.match(service,/amountVerified/);
 assert.match(service,/stored\.status===proposed\.status/);
 assert.match(service,/stored\.currency===proposed\.currency/);
 assert.match(service,/stored\.billingInterval===proposed\.billingInterval/);
 assert.match(service,/stored\.excludesTax===true/);
 assert.doesNotMatch(service,/\.insert\(|\.update\(|\.delete\(|\.upsert\(|\.rpc\(|stripe\.|checkout|service_role/);
});
test('UI renders owner-only detail without forms or approval writes',()=>{
 assert.match(list,/reviewOwnerQueue\(filter\)/);
 assert.match(list,/REVIEW_FORBIDDEN/);
 assert.match(list,/enterpriseQuoteReviewEnabled\(\)/);
 assert.match(detail,/reviewOwnerDetail\(quoteId\)/);
 assert.match(detail,/!detail\.amountVerified/);
 assert.match(detail,/ocultan los importes/);
 assert.match(detail,/Aprobar y rechazar permanecen deshabilitados/);
 assert.doesNotMatch(list+detail,/<form|fetch\(|method\s*:\s*['"]POST['"]|\.insert\(|\.upsert\(|stripe\./i);
});
test('admin navigation and styles respect sandbox and mobile / contrast',()=>{
 assert.match(admin,/workspaceSandboxEnabled\(\)/);
 assert.match(admin,/admin\/direccion\/cotizaciones/);
 assert.match(css,/@media\(max-width:620px\)/);
 assert.match(css,/@media\(forced-colors:active\)/);
 assert.match(css,/var\(--vivo-text\)/);
 assert.match(css,/overflow-x:auto/);
 assert.match(list,/role="region" tabIndex=\{0\}/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseEnterpriseQuoteSelection} from '../lib/enterprise-quote-form.ts';

const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const form=(values={})=>{
 const f=new FormData();
 for(const [k,v] of Object.entries({
  base:'enterprise',seats:'5',bundle:'complete',modules:'[]',...values
 })) f.set(k,String(v));
 return f;
};

test('company selection is recomputed without accepting client supplied monetary amounts',()=>{
 const f=form();
 f.set('annualPrepayCents','1');
 f.set('grantsEntitlements','true');
 const selected=parseEnterpriseQuoteSelection(f);
 assert.equal(selected.seats,5);
 assert.equal(selected.bundle,'complete');
 assert.ok(!('annualPrepayCents' in selected));
 assert.ok(!('grantsEntitlements' in selected));
});
test('modules and bundles cannot be duplicated, forged or combined with cheaper plans',()=>{
 assert.throws(()=>parseEnterpriseQuoteSelection(form({modules:'["nara_copilot","nara_copilot"]'})),/INVALID_MODULES/);
 assert.throws(()=>parseEnterpriseQuoteSelection(form({modules:'["admin_console"]'})),/INVALID_MODULES/);
 assert.throws(()=>parseEnterpriseQuoteSelection(form({bundle:'not_a_bundle'})),/INVALID_BUNDLE/);
 assert.throws(()=>parseEnterpriseQuoteSelection(form({base:'essential'})),/BUNDLE_REQUIRES_ENTERPRISE/);
 assert.throws(()=>parseEnterpriseQuoteSelection(form({base:'growth',bundle:'',modules:'["finance_pro"]'})),/MODULES_REQUIRE_ENTERPRISE/);
});
test('license counts, malformed JSON and undefined plan fail closed',()=>{
 for(const seats of ['0','4','100001','5.5','Infinity','-4','99999999'])
  assert.throws(()=>parseEnterpriseQuoteSelection(form({seats})),/INVALID_SEATS/);
 assert.throws(()=>parseEnterpriseQuoteSelection(form({modules:'not json'})),/INVALID_MODULES/);
 assert.throws(()=>parseEnterpriseQuoteSelection(form({base:'free'})),/INVALID_BASE/);
});
test('customer quote operations are gated to sandbox, verified manager and own tenant',()=>{
 const server=read('lib/enterprise-quote-customer-server.ts');
 const route=read('app/api/enterprise-modular/customer-quote/route.ts');
 assert.match(server,/import 'server-only'/);
 assert.match(server,/enterpriseModularPreviewEnabled\(env\)/);
 assert.match(server,/enterpriseQuotePersistenceEnabled\(env\)/);
 assert.match(server,/GARCILOGA_ENTERPRISE_QUOTE_CUSTOMER_ACTIONS==='1'/);
 assert.match(server,/supportSession\(\)/);
 assert.match(server,/companyContext\(organizationId\)/);
 assert.match(server,/!ctx\|\|!ctx\.manager/);
 assert.match(server,/isPlatformInternalOrganization\(organizationId\)/);
 assert.match(server,/\.eq\('organization_id',organizationId\)/);
 assert.match(route,/trustedWorkspaceMutation\(req\)/);
 assert.match(route,/boundedForm\(req,8192\)/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/RATE_LIMIT_UNAVAILABLE/);
 assert.match(route,/parseEnterpriseQuoteSelection\(form\)/);
 assert.match(route,/CONFIRM_NONBINDING_QUOTE_REVIEW/);
 assert.match(route,/createEnterpriseQuoteDraft\(/);
 assert.match(route,/changeEnterpriseQuote\(/);
 assert.match(route,/grantsEntitlements:false/);
 assert.match(route,/canPurchase:false/);
 assert.doesNotMatch(route,/checkout\.sessions|stripe\.|subscriptions\.create|\.insert\(|\.upsert\(/i);
});
test('customer only gets verified persisted amount and rev, not foreign tenant snapshots',()=>{
 const server=read('lib/enterprise-quote-customer-server.ts');
 assert.match(server,/quoteEnterpriseProposal\(snapshot\.request\)/);
 assert.match(server,/stored\.annualPrepayCents!==expected\.annualPrepayCents/);
 assert.match(server,/snapshot\.organizationId!==organizationId/);
 assert.match(server,/\.eq\('quote_id',quoteId\)/);
 assert.match(server,/\.eq\('revision',summary\.revision\)/);
 assert.match(server,/\.limit\(16\)/);
});
test('customer UI retains identifiers when retrying after a lost response',()=>{
 const component=read('app/teams/[organizationId]/cotizador-modular/customer-quote-controls.tsx');
 const page=read('app/teams/[organizationId]/cotizador-modular/page.tsx');
 assert.match(component,/attempt\.current\?\.fingerprint!==operationKey/);
 assert.match(component,/const quoteId=attempt\.current\.quoteId/);
 assert.match(component,/attempt\.current\.requestKey/);
 assert.match(component,/CONFIRM_NONBINDING_QUOTE_REVIEW/);
 assert.match(component,/Guardar borrador/);
 assert.match(component,/Enviar a revisión/);
 assert.match(page,/const productionReadOnly=enterpriseModularProductionReadOnlyAllowed\(\)/);
 assert.match(page,/customerActionsEnabled=\{!productionReadOnly&&enterpriseQuoteCustomerActionsEnabled\(\)\}/);
 assert.doesNotMatch(page,/customerActionsEnabled=\{enterpriseQuoteCustomerActionsEnabled\(\)\}/);
});

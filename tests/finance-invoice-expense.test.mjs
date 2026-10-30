import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const route=readFileSync(new URL('../app/api/internal/finance/entries/with-document/route.ts',import.meta.url),'utf8');
const migration=readFileSync(new URL('../supabase/migrations/20261103120000_finance_receipt_expense.sql',import.meta.url),'utf8');
const ledger=readFileSync(new URL('../app/internal/finance/page.tsx',import.meta.url),'utf8');
const finops=readFileSync(new URL('../app/internal/finance/finops/page.tsx',import.meta.url),'utf8');

test('invoice expense upload is authenticated, bounded, validated and private',()=>{
 assert.match(route,/financeSession\('finance\.write'\)/);
 assert.match(route,/isTrustedBrowserRequest\(req\)/);
 assert.match(route,/boundedForm\(req,MAX_DOCUMENT_BYTES\+16000\)/);
 assert.match(route,/sniffDocument\(bytes\)/);
 assert.match(route,/sha256/);
 assert.match(route,/cacheControl:'0'/);
 assert.match(route,/storage\.from\('finance-documents'\)/);
 assert.match(route,/verified!==hash/);
 assert.match(route,/if\(!keep\)await bucket\.remove/);
});
test('CFDI subtotal is checked and retained tax scenarios are blocked from automatic import',()=>{
 assert.match(route,/parseCfdiXml/);
 assert.match(route,/record\.discount_cents!==0/);
 assert.match(route,/record\.withheld_tax_cents!==0/);
 assert.match(route,/record\.review_reasons\.length/);
 assert.match(route,/record\.subtot(al|al_cents)/);
 assert.match(route,/computeEntry/);
});
test('database RPC creates invoice-linked expense transactionally and prevents repeat uploads',()=>{
 assert.match(migration,/finance_create_receipt_expense_v1/);
 assert.match(migration,/finance_actor_allowed_v2/);
 assert.match(migration,/pg_advisory_xact_lock/);
 assert.match(migration,/DUPLICATE_DOCUMENT/);
 assert.match(migration,/finance_create_entry_v2\(p_actor,p_request,p_entry\)/);
 assert.match(migration,/insert into public\.finance_documents/);
 assert.match(migration,/finance_receipt_expense_recorded/);
 assert.match(migration,/grant execute[\s\S]*to service_role/);
});
test('invoice receipts are visible in the finance ledger and monthly expense dashboard',()=>{
 assert.match(ledger,/entries\/with-document/);
 assert.match(ledger,/Ver factura/);
 assert.match(ledger,/finance_documents/);
 assert.match(finops,/Gastos realizados este mes/);
 assert.match(finops,/finance_entries/);
 assert.match(finops,/eq\('status','confirmed'\)/);
});

test('finance failures are visible to user and searchable by safe reference',()=>{
 assert.match(route,/finance_receipt_upload_rejected/);
 assert.match(route,/receipt_ref/);
 assert.match(ledger,/params\.receipt_error/);
 assert.match(ledger,/params\.receipt_ref/);
 assert.match(ledger,/params\.error/);
 assert.match(finops,/params\.error/);
});

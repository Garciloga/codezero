import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';
// Applies the Stripe tax ledger migration on an isolated PostgreSQL and checks idempotency, ordering and privileges.
const db=new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;grant usage on schema public to service_role,anon,authenticated;
create table public.profiles(id uuid primary key);create table public.organizations(id uuid primary key);`);
await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261106090000_finance_stripe_tax_documents.sql',import.meta.url),'utf8'));
const doc=(o={})=>({stripe_id:'in_1TestTaxA1',kind:'invoice',livemode:false,customer_id:'cus_TestTax01',invoice_id:'in_1TestTaxA1',subscription_id:'sub_TestTax01',currency:'mxn',status:'open',
 billing_reason:'subscription_cycle',subtotal:100000,discount:0,tax:16000,tax_inclusive:0,tax_exclusive:16000,total:116000,amount_paid:0,has_proration:false,
 tax_lines:[{amount:16000,inclusive:false,country:'MX',tax_type:'vat'}],review_reasons:[],refund_ids:[],issued_at:'2026-11-03T10:00:00Z',source_created:1793000000,last_event_id:'evt_TestTax01',fetched_at:'2026-11-03T10:00:01Z',...o});
const up=async d=>(await db.query('select public.finance_stripe_tax_upsert_v1($1::jsonb) r',[JSON.stringify(d)])).rows[0].r;
await db.exec('set role service_role');
const row=async()=>(await db.query(`select * from public.finance_stripe_tax_documents where stripe_id='in_1TestTaxA1'`)).rows[0];
assert.equal(await up(doc()),'in_1TestTaxA1');assert.equal(await up(doc()),'in_1TestTaxA1');
assert.equal((await db.query('select count(*)::int n from public.finance_stripe_tax_documents')).rows[0].n,1);console.log('PASS replay keeps one row');
assert.equal(await up(doc({status:'paid',amount_paid:116000,fetched_at:'2026-11-03T10:05:00Z',last_event_id:'evt_TestTax02'})),'in_1TestTaxA1');
assert.equal(await up(doc({status:'open',fetched_at:'2026-11-03T10:02:00Z'})),'stale');
assert.equal((await row()).status,'paid');assert.equal(Number((await row()).amount_paid),116000);console.log('PASS older snapshot never overwrites newer state');
assert.equal(await up(doc({currency:'usd',fetched_at:'2026-11-03T11:00:00Z'})),'stale');assert.equal((await row()).currency,'mxn');console.log('PASS identity (currency/kind/mode) immutable');
await assert.rejects(()=>up(doc({stripe_id:'cn_1TestTaxB1',kind:'credit_note',tax:1,tax_inclusive:0,tax_exclusive:0})));console.log('PASS tax must equal inclusive + exclusive');
await assert.rejects(()=>up(doc({stripe_id:'xx_bad'})));console.log('PASS Stripe id format enforced');
const priv=(await db.query(`select has_table_privilege('authenticated','public.finance_stripe_tax_documents','select') a,has_table_privilege('anon','public.finance_stripe_tax_documents','select') b,has_function_privilege('authenticated','public.finance_stripe_tax_upsert_v1(jsonb)','execute') c,has_function_privilege('service_role','public.finance_stripe_tax_upsert_v1(jsonb)','execute') d`)).rows[0];
assert.deepEqual(priv,{a:false,b:false,c:false,d:true});console.log('PASS server-only privileges');

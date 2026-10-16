import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {stripePaidInvoiceBreakdown} from '../lib/stripe-finance-invoice.ts';
const invoice={id:'in_fixture',customer:'cus_fixture',currency:'mxn',status:'paid',
 total:29000,total_excluding_tax:25000,total_taxes:[{amount:4000}],amount_paid:29000};
test('cycle 15: invoice base, tax and paid amount are reconciled using Stripe source cents',()=>{
 assert.deepEqual(stripePaidInvoiceBreakdown(invoice),{invoiceId:'in_fixture',customerId:'cus_fixture',
  baseCents:25000,taxCents:4000,totalCents:29000,paidCents:29000,needsTaxReview:false,
  needsPaymentReview:false,reconciliationStatus:'pending'});
 assert.equal(stripePaidInvoiceBreakdown({...invoice,total_taxes:[{amount:0}],total_excluding_tax:29000})?.needsTaxReview,true);
});
test('cycle 15: incompatible currencies, unpaid invoices and contradictory invoice totals fail closed',()=>{
 for(const v of [{currency:'usd'},{status:'open'},{amount_paid:30000},{total_taxes:null},
  {total_taxes:[{amount:4500}]},{total_excluding_tax:null},{total:NaN},{customer:null}])
  assert.equal(stripePaidInvoiceBreakdown({...invoice,...v}),null);
});
test('cycle 15: webhook records a paid invoice idempotently before acknowledging Stripe',()=>{
 const hook=readFileSync(new URL('../app/api/stripe/webhook/route.ts',import.meta.url),'utf8');
 assert.match(hook,/finance_record_stripe_invoice/);
 assert.match(hook,/STRIPE_FINANCE_LEDGER_UNAVAILABLE/);
 const sql=readFileSync(new URL('../supabase/drafts/2026-10/stripe-invoice-finance-ledger.DRAFT.sql',import.meta.url),'utf8');
 for(const s of ['ON CONFLICT(invoice_id) DO UPDATE','pg_advisory_xact_lock','stripe_invoice_finance_recorded','ENABLE ROW LEVEL SECURITY',
  'REVOKE ALL ON FUNCTION public.finance_record_stripe_invoice','TO service_role'])
   assert.ok(sql.includes(s),s);
});

test('cycle 19: zero IVA and out-of-band Stripe invoice remain flagged, never claim cash reconciliation',()=>{
 const m=stripePaidInvoiceBreakdown({...invoice,paid_out_of_band:true});
 assert.equal(m?.needsPaymentReview,true);
 assert.equal(m?.reconciliationStatus,'pending');
 assert.equal(stripePaidInvoiceBreakdown({...invoice,amount_paid:1000})?.needsPaymentReview,true);
 const source=readFileSync(new URL('../app/api/stripe/webhook/route.ts',import.meta.url),'utf8');
 assert.ok(source.includes('p_payment_review:statement.needsPaymentReview'));
 const sql=readFileSync(new URL('../supabase/drafts/2026-10/stripe-invoice-finance-ledger.DRAFT.sql',import.meta.url),'utf8');
 assert.match(sql,/reconciliation_status text NOT NULL DEFAULT 'pending'/);
 assert.match(sql,/needs_payment_review/);
 assert.match(sql,/DROP FUNCTION IF EXISTS public.finance_record_stripe_invoice\(text,text,bigint,bigint,bigint,bigint\)/);
});

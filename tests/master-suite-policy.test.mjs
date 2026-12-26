import test from 'node:test';
import assert from 'node:assert/strict';
import {invoiceFinancialView,formatStripeAmount,recurringRunRate} from '../lib/stripe-financial-view.ts';
import {parseAnnouncement} from '../lib/announcements.ts';
import {SUITE_COPY,SUITE_SOLUTIONS} from '../lib/suite-catalog.ts';
const base={id:'in_test',created:1793707200,currency:'mxn',status:'paid',subtotal_excluding_tax:10000,total_discount_amounts:[{amount:1000}],total_taxes:[{amount:1440,tax_behavior:'exclusive',taxability_reason:'standard_rated',tax_rate_details:{tax_rate:'txr_mx'}}],total:10440,amount_paid:10440,amount_remaining:0,pre_payment_credit_notes_amount:0,post_payment_credit_notes_amount:0,hosted_invoice_url:null,invoice_pdf:null};
test('invoice tax is Stripe truth: discounts, inclusive, exclusive, exemption, partial payment and credit adjustments',()=>{
const row=invoiceFinancialView(base);assert.equal(row.subtotal,10000);assert.equal(row.discounts,1000);assert.equal(row.taxes,1440);assert.equal(row.paid,10440);
const inclusive=invoiceFinancialView({...base,total:10000,amount_paid:10000,total_taxes:[{...base.total_taxes[0],amount:1379,tax_behavior:'inclusive'}]});assert.equal(inclusive.total,10000);assert.equal(inclusive.taxes,1379);assert.equal(inclusive.breakdown[0].behavior,'inclusive');
const exempt=invoiceFinancialView({...base,total_taxes:[],total:9000,amount_paid:4000,amount_remaining:5000,post_payment_credit_notes_amount:500});assert.equal(exempt.taxes,0);assert.equal(exempt.paid,4000);assert.equal(exempt.remaining,5000);assert.equal(exempt.creditsAfterPayment,500);
assert.equal(invoiceFinancialView({...base,subtotal_excluding_tax:null,total_taxes:null}).taxes,null);
assert.match(formatStripeAmount(100,'jpy','en-US'),/100/);assert.match(formatStripeAmount(100,'mxn','en-US'),/1\.00/);assert.match(formatStripeAmount(1000,'kwd','en-US'),/1\.000/);
});
const item=(currency,cents,interval='month',quantity=1)=>({quantity,price:{currency,unit_amount:cents,billing_scheme:'per_unit',recurring:{interval,interval_count:1,usage_type:'licensed'}}});
test('MRR separates currencies, normalizes annual and seats, excludes canceled and metered',()=>{
const r=recurringRunRate([{status:'active',items:{data:[item('mxn',120000,'year',2),item('usd',1000)]}},{status:'canceled',items:{data:[item('mxn',999999)]}},{status:'active',items:{data:[{...item('mxn',100),price:{...item('mxn',100).price,recurring:{interval:'month',interval_count:1,usage_type:'metered'}}}]}}]);
assert.deepEqual(r.currencies,[{currency:'mxn',mrr:20000,arr:240000},{currency:'usd',mrr:1000,arr:12000}]);
});
const form=(changes={})=>{const f=new FormData();for(const[k,v]of Object.entries({title:'Aviso operativo',body:'Texto de prueba',scope:'global',kind:'maintenance',tone:'warning',priority:'3',state:'published',starts_at:'2026-11-03T14:00:00Z',ends_at:'2026-11-04T14:00:00Z',...changes}))f.set(k,v);return f;};
test('announcement rejects malformed segments and time windows, strips unused recipients',()=>{
assert.ok(parseAnnouncement(form()));assert.equal(parseAnnouncement(form({ends_at:'2026-01-01'})),null);assert.equal(parseAnnouncement(form({scope:'team'})),null);assert.equal(parseAnnouncement(form({scope:'users',target_users:'invalid'})),null);assert.equal(parseAnnouncement(form({tone:'javascript:alert(1)'})),null);
assert.deepEqual(parseAnnouncement(form({organization_id:'attacker',target_users:'attacker'})).target_users,[]);
});
test('suite copy parity in ES EN PT FR, public destinations and no internal project labels',()=>{
for(const locale of ['en','pt','fr'])assert.deepEqual(Object.keys(SUITE_COPY[locale]),Object.keys(SUITE_COPY.es));
for(const product of SUITE_SOLUTIONS){for(const locale of ['es','en','pt','fr'])assert.equal(product[locale].length,3);assert.ok(product.href.startsWith('/'));}
assert.doesNotMatch(JSON.stringify(SUITE_SOLUTIONS),/Nara|Orbit|Detroid|codezero/i);
});

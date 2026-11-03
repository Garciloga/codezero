import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {invoiceDocument,creditNoteDocument,checkoutDocument,refundDocument,taxSummary,operationLabel,snapshotDiff,referencedRateIds,creditNoteRefundIds} from '../lib/stripe-tax-ledger.ts';

// Fixtures follow the shape of Stripe Test Mode objects (API 2025+ `total_taxes`, legacy `total_tax_amounts`).
const mxRate={id:'txr_mxiva16',object:'tax_rate',country:'MX',state:null,tax_type:'vat',percentage:16,effective_percentage:16,display_name:'IVA',jurisdiction:'MX',inclusive:false};
const exclusiveMx={id:'in_test_mx0001',object:'invoice',livemode:false,customer:'cus_testmx0001',currency:'mxn',status:'paid',billing_reason:'subscription_create',
 subtotal:100000,subtotal_excluding_tax:100000,total_discount_amounts:[{amount:10000}],total_excluding_tax:90000,total:104400,amount_paid:104400,created:1793000000,
 status_transitions:{finalized_at:1793000010,paid_at:1793000020},automatic_tax:{enabled:true,status:'complete'},customer_tax_exempt:'none',customer_address:{country:'MX'},
 parent:{subscription_details:{subscription:'sub_testmx0001'}},payment_intent:'pi_testmx0001',number:'GARC-0001',
 total_taxes:[{amount:14400,tax_behavior:'exclusive',taxable_amount:90000,taxability_reason:'standard_rated',type:'tax_rate_details',tax_rate_details:{tax_rate:'txr_mxiva16'}}],
 lines:{data:[{amount:100000}],has_more:false}};

test('exclusive IVA: Stripe amounts copied verbatim, revenue excludes tax',()=>{
 const d=invoiceDocument(exclusiveMx,new Map([['txr_mxiva16',mxRate]]));
 assert.equal(d.subtotal,100000);assert.equal(d.discount,10000);assert.equal(d.tax,14400);assert.equal(d.tax_exclusive,14400);assert.equal(d.tax_inclusive,0);assert.equal(d.total,104400);
 assert.equal(d.tax_lines[0].tax_type,'vat');assert.equal(d.tax_lines[0].country,'MX');assert.equal(d.tax_lines[0].percentage,16);assert.equal(d.tax_lines[0].taxable_amount,90000);
 assert.equal(d.subscription_id,'sub_testmx0001');assert.equal(d.number,'GARC-0001');assert.equal(d.paid_at,new Date(1793000020000).toISOString());assert.deepEqual(d.review_reasons,[]);
 assert.equal(operationLabel(d),'Alta de suscripción');
 const [s]=taxSummary([d]);assert.equal(s.collected,104400);assert.equal(s.revenue,90000);assert.equal(s.tax,14400);assert.equal(s.discounts,10000);
});

test('inclusive VAT (legacy shape): tax is inside the price, total is not inflated',()=>{
 const d=invoiceDocument({...exclusiveMx,id:'in_test_eu0001',currency:'eur',total_taxes:undefined,subtotal:12100,total_discount_amounts:[],total_excluding_tax:10000,total:12100,amount_paid:12100,
  total_tax_amounts:[{amount:2100,inclusive:true,taxable_amount:10000,tax_rate:{id:'txr_es21',country:'ES',tax_type:'vat',percentage:21,inclusive:true}}]});
 assert.equal(d.tax,2100);assert.equal(d.tax_inclusive,2100);assert.equal(d.tax_exclusive,0);assert.equal(d.total,12100);assert.deepEqual(d.review_reasons,[]);
 const [s]=taxSummary([d]);assert.equal(s.revenue,10000);assert.equal(s.tax,2100);
});

test('reverse charge and exempt customers keep Stripe zero tax and reason',()=>{
 const d=invoiceDocument({...exclusiveMx,id:'in_test_rc0001',currency:'eur',customer_tax_exempt:'reverse',customer_address:{country:'DE'},total_discount_amounts:[],total_excluding_tax:100000,total:100000,amount_paid:100000,
  total_taxes:[{amount:0,tax_behavior:'exclusive',taxable_amount:100000,taxability_reason:'reverse_charge',tax_rate_details:{tax_rate:'txr_de0'}}]});
 assert.equal(d.tax,0);assert.equal(d.tax_lines[0].taxability_reason,'reverse_charge');assert.equal(d.customer_country,'DE');
 const [s]=taxSummary([d,{...d,stripe_id:'in_x',customer_tax_exempt:'exempt'}]);assert.equal(s.reverse_charge,1);assert.equal(s.exempt,1);assert.equal(s.tax,0);
});

test('renewal and plan change with proration are labelled; inconsistent totals are flagged, never corrected',()=>{
 const renewal=invoiceDocument({...exclusiveMx,billing_reason:'subscription_cycle'});assert.equal(operationLabel(renewal),'Renovación');
 const change=invoiceDocument({...exclusiveMx,billing_reason:'subscription_update',lines:{data:[{amount:-5000,parent:{subscription_item_details:{proration:true}}},{amount:8000,parent:{subscription_item_details:{proration:true}}}],has_more:false}});
 assert.equal(change.has_proration,true);assert.equal(operationLabel(change),'Cambio de plan (prorrateo)');
 const bad=invoiceDocument({...exclusiveMx,total:104401});assert.equal(bad.total,104401);assert.ok(bad.review_reasons.includes('TOTAL_EXCLUDING_TAX_MISMATCH'));
 const pending=invoiceDocument({...exclusiveMx,automatic_tax:{enabled:true,status:'requires_location_inputs'}});assert.ok(pending.review_reasons.includes('AUTOMATIC_TAX_REQUIRES_LOCATION_INPUTS'));
});

test('credit notes reverse revenue and tax with Stripe split; refunds without one are kept apart',()=>{
 const inv=invoiceDocument(exclusiveMx);
 const cn=creditNoteDocument({id:'cn_test_0001',livemode:false,customer:'cus_testmx0001',invoice:'in_test_mx0001',currency:'mxn',status:'issued',reason:'product_unsatisfactory',
  subtotal:50000,total_excluding_tax:45000,total:52200,created:1793100000,discount_amounts:[{amount:5000}],refunds:[{refund:'re_test_0001',amount_refunded:52200}],
  total_taxes:[{amount:7200,tax_behavior:'exclusive',taxable_amount:45000,tax_rate_details:{tax_rate:'txr_mxiva16'}}]});
 assert.equal(cn.tax,7200);assert.deepEqual(cn.refund_ids,['re_test_0001']);assert.equal(operationLabel(cn),'Nota de crédito');
 const covered=refundDocument({id:'re_test_0001',amount:52200,currency:'mxn',status:'succeeded',created:1793100001,payment_intent:'pi_testmx0001'},true);
 const loose=refundDocument({id:'re_test_0002',amount:1000,currency:'mxn',status:'succeeded',created:1793100002},false);
 assert.equal(loose.tax,0);assert.deepEqual(loose.review_reasons,['REFUND_WITHOUT_CREDIT_NOTE']);
 const [s]=taxSummary([inv,cn,covered,loose]);
 assert.equal(s.credit_notes,45000);assert.equal(s.credit_note_tax,7200);assert.equal(s.net_revenue,45000);assert.equal(s.net_tax,7200);
 assert.equal(s.unallocated_refunds,1000,'refund not covered by a credit note is never split by a percentage');
 const voided=taxSummary([inv,{...cn,status:'void'}])[0];assert.equal(voided.net_tax,14400);
 assert.deepEqual(creditNoteRefundIds({refund:'re_legacy01'}),['re_legacy01']);
});

test('payment Checkout uses Stripe total_details; subscription Checkout is left to its invoice',()=>{
 const s={id:'cs_test_a1b2c3d4',mode:'payment',invoice:null,livemode:false,currency:'mxn',amount_subtotal:50000,amount_total:58000,created:1793200000,payment_status:'paid',
  customer:'cus_testmx0001',payment_intent:'pi_testmx0002',automatic_tax:{enabled:true,status:'complete'},customer_details:{tax_exempt:'none',address:{country:'MX'}},
  total_details:{amount_discount:0,amount_tax:8000,breakdown:{taxes:[{amount:8000,taxable_amount:50000,taxability_reason:'standard_rated',rate:{id:'txr_mxiva16',country:'MX',tax_type:'vat',percentage:16,inclusive:false}}]}}};
 const d=checkoutDocument(s);assert.equal(d.tax,8000);assert.equal(d.tax_exclusive,8000);assert.equal(d.total,58000);assert.equal(d.status,'paid');
 assert.equal(checkoutDocument({...s,mode:'subscription'}),null);assert.equal(checkoutDocument({...s,invoice:'in_test_mx0001'}),null);
 assert.ok(checkoutDocument({...s,total_details:{amount_tax:8000}}).review_reasons.includes('TAX_BREAKDOWN_MISSING'));
});

test('invoices without Stripe Tax record zero, not an assumed rate',()=>{
 const d=invoiceDocument({...exclusiveMx,automatic_tax:{enabled:false,status:null},total_taxes:[],total_discount_amounts:[],total_excluding_tax:100000,total:100000});
 assert.equal(d.tax,0);assert.equal(d.automatic_tax,null);assert.deepEqual(d.review_reasons,[]);
 assert.deepEqual(referencedRateIds(exclusiveMx),['txr_mxiva16']);
});

test('reconciliation diff detects changed and missing snapshots',()=>{
 const d=invoiceDocument(exclusiveMx);
 assert.deepEqual(snapshotDiff(null,d),['missing']);assert.deepEqual(snapshotDiff({...d},d),[]);assert.deepEqual(snapshotDiff({...d,status:'open'},d),['status']);
});

test('webhook, migration and UI wiring: idempotent, read-only, no fixed tax rate',()=>{
 const webhook=readFileSync('app/api/stripe/webhook/route.ts','utf8');
 const server=readFileSync('lib/stripe-tax-ledger-server.ts','utf8');
 const lib=readFileSync('lib/stripe-tax-ledger.ts','utf8');
 const sql=readFileSync('supabase/migrations/20261106090000_finance_stripe_tax_documents.sql','utf8');
 const crm=readFileSync('app/admin/direccion/clientes/[accountId]/page.tsx','utf8');
 assert.ok(webhook.indexOf('claimStripeEvent(admin,event)')<webhook.indexOf('recordStripeTaxEvent(stripe,admin,event)'),'tax snapshot runs inside the event lease');
 assert.match(server,/finance_stripe_tax_upsert_v1/);
 assert.doesNotMatch(server,/\.(create|update|del|pay|finalizeInvoice|voidInvoice)\(/,'never writes to Stripe');
 assert.doesNotMatch(lib+server,/0\.16|\*\s*16|\/\s*1\.16/,'no hard-coded IVA percentage');
 assert.match(sql,/stripe_id text primary key/);assert.match(sql,/where excluded\.fetched_at>=d\.fetched_at/);assert.match(sql,/check\(tax=tax_inclusive\+tax_exclusive\)/);
 assert.match(sql,/revoke all on public\.finance_stripe_tax_documents from public,anon,authenticated/);
 assert.match(crm,/finance_stripe_tax_documents/);assert.match(crm,/eq\('organization_id',a\.organization_id\)/);
});

// Behaviour of the webhook recorder with a fake Stripe (read-only methods only) and a fake database.
import {loadTs} from './helpers/load-typescript.mjs';
function recorder(){
 const store=new Map(),rpcs=[],stripeCalls=[];
 const q=(table)=>{const f=[];const b={select(){return b;},eq(c,v){f.push(['eq',c,v]);return b;},contains(c,v){f.push(['contains',c,v]);return b;},limit(){return b;},
  maybeSingle:async()=>({data:table==='finance_stripe_tax_documents'?store.get(f.find(x=>x[1]==='stripe_id')?.[2])??null:table==='company_seat_orders'?{organization_id:'00000000-0000-4000-8000-000000000001'}:null,error:null}),
  then(ok,ko){const rows=[...store.values()].filter(r=>f.every(([op,c,v])=>op==='eq'?r[c]===v:(r[c]??[]).includes(v[0])));return Promise.resolve({data:rows,error:null}).then(ok,ko);}};return b;};
 const admin={from:q,rpc:async(name,args)=>{rpcs.push(name);assert.equal(name,'finance_stripe_tax_upsert_v1');store.set(args.p_doc.stripe_id,{...args.p_doc});return {data:args.p_doc.stripe_id,error:null};}};
 const track=(name,fn)=>async(...a)=>{stripeCalls.push(name);return fn(...a);};
 const stripe={invoices:{retrieve:track('invoices.retrieve',async()=>structuredClone(exclusiveMx))},taxRates:{retrieve:track('taxRates.retrieve',async()=>mxRate)},
  creditNotes:{retrieve:track('creditNotes.retrieve',async()=>({id:'cn_test_0001',customer:'cus_testmx0001',invoice:'in_test_mx0001',currency:'mxn',status:'issued',subtotal:50000,total_excluding_tax:50000,total:58000,created:1793100000,refunds:[{refund:'re_test_0001'}],total_taxes:[{amount:8000,tax_behavior:'exclusive',tax_rate_details:{tax_rate:'txr_mxiva16'}}]}))},
  refunds:{retrieve:track('refunds.retrieve',async id=>({id,amount:58000,currency:'mxn',status:'succeeded',created:1793100001})),list:track('refunds.list',async()=>({data:[{id:'re_test_0001',amount:58000,currency:'mxn',status:'succeeded',created:1793100001}]}))},
  checkout:{sessions:{retrieve:track('checkout.sessions.retrieve',async()=>assert.fail('subscription checkout is recorded from its invoice'))}}};
 const mod=loadTs('lib/stripe-tax-ledger-server.ts',{'./admin':{createAdminSupabase:()=>admin},stripe:class{}});
 return {mod,stripe,admin,store,rpcs,stripeCalls};
}
test('recorder: replayed invoice events converge on one row with Stripe values',async()=>{
 const r=recorder();const ev={id:'evt_test_inv001',type:'invoice.paid',data:{object:{id:'in_test_mx0001'}}};
 await r.mod.recordStripeTaxEvent(r.stripe,r.admin,ev);await r.mod.recordStripeTaxEvent(r.stripe,r.admin,{...ev,id:'evt_test_inv002',type:'invoice.finalized'});
 assert.equal(r.store.size,1);const row=r.store.get('in_test_mx0001');
 assert.equal(row.tax,14400);assert.equal(row.total,104400);assert.equal(row.organization_id,'00000000-0000-4000-8000-000000000001');assert.equal(row.tax_lines[0].jurisdiction,'MX');
 assert.equal(row.last_event_id,'evt_test_inv002');
});
test('recorder: refund before its credit note is flagged, then cleared once the credit note arrives',async()=>{
 const r=recorder();
 await r.mod.recordStripeTaxEvent(r.stripe,r.admin,{id:'evt_test_ref001',type:'charge.refunded',data:{object:{id:'ch_test_0001'}}});
 assert.deepEqual(r.store.get('re_test_0001').review_reasons,['REFUND_WITHOUT_CREDIT_NOTE']);
 await r.mod.recordStripeTaxEvent(r.stripe,r.admin,{id:'evt_test_cn0001',type:'credit_note.created',data:{object:{id:'cn_test_0001'}}});
 assert.deepEqual(r.store.get('re_test_0001').review_reasons,[]);assert.equal(r.store.get('cn_test_0001').tax,8000);
 await r.mod.recordStripeTaxEvent(r.stripe,r.admin,{id:'evt_test_cs0001',type:'checkout.session.completed',data:{object:{id:'cs_test_sub',mode:'subscription'}}});
 await r.mod.recordStripeTaxEvent(r.stripe,r.admin,{id:'evt_test_other',type:'customer.created',data:{object:{id:'cus_x'}}});
 assert.ok(r.stripeCalls.every(c=>/\.(retrieve|list)$/.test(c)),'Stripe is only read');
});

import {stripeTaxEnabled,taxCompatiblePrice,checkoutTaxParams,INCLUSIVE_PRICE_DATA} from '../lib/stripe-tax-config.ts';
test('Stripe Tax activation: off by default, inclusive-only, never raises a price',()=>{
 const on={GARCILOGA_STRIPE_TAX_ENABLED:'1'},off={};
 assert.equal(stripeTaxEnabled(off),false);assert.deepEqual(checkoutTaxParams(true,off),{});assert.deepEqual(INCLUSIVE_PRICE_DATA(off),{});
 assert.equal(taxCompatiblePrice({tax_behavior:'exclusive'},off),true);
 assert.equal(taxCompatiblePrice({tax_behavior:'inclusive'},on),true);
 for(const b of ['exclusive','unspecified',null,undefined])assert.equal(taxCompatiblePrice({tax_behavior:b},on),false,'non-inclusive price refused: '+b);
 assert.deepEqual(checkoutTaxParams(false,on).automatic_tax,{enabled:true});assert.equal(checkoutTaxParams(false,on).customer_update,undefined);
 assert.deepEqual(checkoutTaxParams(true,on).customer_update,{address:'auto',name:'auto'});assert.deepEqual(INCLUSIVE_PRICE_DATA(on),{tax_behavior:'inclusive'});
 for(const f of ['app/api/stripe/checkout/route.ts','app/api/stripe/seats/route.ts','app/api/opportunities/checkout/route.ts'])assert.match(readFileSync(f,'utf8'),/checkoutTaxParams\(/,f);
 assert.doesNotMatch(readFileSync('app/api/stripe/checkout/route.ts','utf8')+readFileSync('app/api/stripe/seats/route.ts','utf8'),/default_tax_rates|tax_rates:/,'no manual tax rates alongside automatic tax');
});

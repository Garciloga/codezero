import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {authorizedScheduler,refreshDays,handleBIRefreshRequest} from '../lib/business-intelligence/refresh-job.mjs';
import {seatInvoicePayment,recordSeatInvoicePayment} from '../lib/business-intelligence/finance-ledger.mjs';

const SECRET='s'.repeat(32);
const request=auth=>new Request('https://garciloga.test/api/cron/bi-refresh',{headers:auth?{authorization:auth}:{}});
const now=new Date('2026-10-21T00:20:00Z');

test('scheduler auth fails closed without a strong secret or exact bearer token',()=>{
 assert.equal(authorizedScheduler(request('Bearer '+SECRET),SECRET),true);
 for(const auth of [null,'Bearer '+SECRET+'x','bearer '+SECRET,SECRET,'Bearer '])
  assert.equal(authorizedScheduler(request(auth),SECRET),false,String(auth));
 for(const secret of [undefined,'','short'])
  assert.equal(authorizedScheduler(request('Bearer '+secret),secret),false);
});

test('refresh targets completed UTC days, newest first',()=>{
 assert.deepEqual(refreshDays(now),['2026-10-20','2026-10-19']);
 assert.deepEqual(refreshDays(new Date('2024-03-01T23:59:59Z'),3),['2024-02-29','2024-02-28','2024-02-27']);
});

test('worker never calls the database for unauthenticated requests',async()=>{
 let calls=0;
 const response=await handleBIRefreshRequest(request('Bearer wrong'),{secret:SECRET,rpc:async()=>{calls++;return {data:0,error:null};},now});
 assert.equal(response.status,401);
 assert.equal(calls,0);
 assert.equal(response.headers.get('cache-control'),'no-store');
});

test('worker refreshes each day and reports rows written',async()=>{
 const calls=[];
 const response=await handleBIRefreshRequest(request('Bearer '+SECRET),{secret:SECRET,now,rpc:async(name,args)=>{calls.push([name,args]);return {data:16,error:null};}});
 assert.equal(response.status,200);
 assert.deepEqual(calls,[['bi_refresh_daily_metrics',{p_day:'2026-10-20'}],['bi_refresh_daily_metrics',{p_day:'2026-10-19'}]]);
 assert.deepEqual(await response.json(),{ok:true,results:[{day:'2026-10-20',status:'succeeded',rowsWritten:16},{day:'2026-10-19',status:'succeeded',rowsWritten:16}]});
});

test('a failing day is logged with a sanitized code, others still run, and the job reports 500',async()=>{
 const calls=[];
 const response=await handleBIRefreshRequest(request('Bearer '+SECRET),{secret:SECRET,now,rpc:async(name,args)=>{
  calls.push([name,args]);
  if(name==='bi_refresh_daily_metrics'&&args.p_day==='2026-10-20')return {data:null,error:{message:'ERROR: BI_DAY_NOT_COMPLETE at line 9 secret=abc'}};
  return {data:4,error:null};
 }});
 assert.equal(response.status,500);
 assert.deepEqual(calls[1],['bi_record_refresh_failure',{p_day:'2026-10-20',p_error:'BI_DAY_NOT_COMPLETE'}]);
 const body=await response.json();
 assert.equal(body.ok,false);
 assert.deepEqual(body.results[1],{day:'2026-10-19',status:'succeeded',rowsWritten:4});
 assert.doesNotMatch(JSON.stringify(body),/secret=abc/);
});

test('vercel schedules the BI worker daily after midnight UTC',()=>{
 const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
 assert.deepEqual(config.crons.filter(c=>c.path==='/api/cron/bi-refresh'),[{path:'/api/cron/bi-refresh',schedule:'20 0 * * *'}]);
 const route=readFileSync(new URL('../app/api/cron/bi-refresh/route.ts',import.meta.url),'utf8');
 assert.match(route,/process\.env\.CRON_SECRET/);
});

const invoice={id:'in_123',status:'paid',amount_paid:149900,currency:'MXN',status_transitions:{paid_at:1792454400}};
test('finance connector maps a paid seat invoice to one MXN-cents ledger row',()=>{
 assert.deepEqual(seatInvoicePayment(invoice,{organization_id:'org-1'}),{
  stripe_invoice_id:'in_123',organization_id:'org-1',amount_cents:149900,currency:'mxn',paid_at:'2026-10-20T00:00:00.000Z'});
 for(const bad of [{...invoice,status:'open'},{...invoice,amount_paid:0},{...invoice,amount_paid:1.5},{...invoice,currency:'pesos'},{...invoice,status_transitions:{}}])
  assert.equal(seatInvoicePayment(bad,{organization_id:'org-1'}),null);
 assert.equal(seatInvoicePayment(invoice,null),null,'personal subscriptions are not company revenue');
 assert.equal(seatInvoicePayment(invoice,{organization_id:null}),null);
});

test('finance connector looks up the seat order by subscription and customer, and upserts idempotently',async()=>{
 const log=[];
 const admin={from(table){
  const q={table,filters:[]};
  return {
   select(){return this;},
   eq(k,v){q.filters.push([k,v]);return this;},
   async maybeSingle(){log.push(['lookup',q]);return {data:{organization_id:'org-9'},error:null};},
   async upsert(row,options){log.push(['upsert',table,row,options]);return {error:null};}
  };
 }};
 assert.equal(await recordSeatInvoicePayment(admin,invoice,'sub_1','cus_1'),true);
 assert.deepEqual(log[0][1].filters,[['stripe_subscription_id','sub_1'],['stripe_customer_id','cus_1']]);
 assert.equal(log[1][1],'bi_finance_payments');
 assert.deepEqual(log[1][3],{onConflict:'stripe_invoice_id',ignoreDuplicates:true});
 assert.equal(await recordSeatInvoicePayment(admin,{...invoice,status:'open'},'sub_1','cus_1'),false);
 assert.equal(log.length,2,'unpaid invoices never query or write');
});

test('stripe webhook records paid seat invoices for BI',()=>{
 const webhook=readFileSync(new URL('../app/api/stripe/webhook/route.ts',import.meta.url),'utf8');
 assert.match(webhook,/if\(event\.type==='invoice\.paid'\)await recordSeatInvoicePayment\(admin,invoice,invoiceSubscriptionId,customerId\)/);
});

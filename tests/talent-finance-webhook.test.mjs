import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {talentWebhook} from '../lib/talent/finance/webhook-handler.ts';
const secret='whsec_disposable_unit_fixture';
function fixture(live=false){
 const stripe=new Stripe('sk_test_disposable_fixture');const states=new Map();let posts=0,fail=false;
 const invoice={id:'in_test',livemode:live,automatic_tax:{enabled:true},customer:'cus_test',status:'paid',total:11600,amount_paid:11600,total_taxes:[{amount:1600}],parent:null};
 stripe.invoices.retrieve=async()=>invoice;stripe.invoicePayments.list=async()=>({data:[]});
 const query={select(){return this},eq(){return this},maybeSingle:async()=>({data:{organization_id:'org_test',id:'row_test'},error:null})};
 const db={from:()=>query,rpc:async(name,args)=>{
  if(name==='talent_finance_claim_event_v1'){
   const status=states.get(args.p_event_id);if(status==='processed'||status==='busy')return{data:status,error:null};states.set(args.p_event_id,'busy');return{data:'claimed',error:null};
  }
  if(name==='talent_finance_finish_event_v1'){states.set(args.p_event_id,args.p_success?'processed':'retry');return{data:true,error:null}}
  if(name==='talent_finance_invoice_event_v1'){if(fail)return{data:null,error:{message:'transient'}};posts++;return{data:true,error:null}}
  throw Error(name);
 }};
 const deps={stripe:()=>stripe,db:()=>db,secret:()=>secret,livemode:live};
 return{deps,states,get posts(){return posts},setFail(v){fail=v}};
}
function request(id='evt_fixture',type='invoice.paid',live=false,tamper=false){
 const body=JSON.stringify({id,type,livemode:live,created:Math.floor(Date.now()/1000),data:{object:{id:'in_test'}}});
 const signature=Stripe.webhooks.generateTestHeaderString({payload:body,secret});
 return new Request('https://example.test/api/talent/stripe-test/webhook',{method:'POST',body:tamper?body+' ':body,headers:{'stripe-signature':signature}});
}
test('real SDK signature verification rejects tampering and live events before DB',async()=>{
 const f=fixture();assert.equal((await talentWebhook(request('evt_bad','invoice.paid',false,true),f.deps)).status,400);
 assert.equal((await talentWebhook(request('evt_live','invoice.paid',true),f.deps)).status,400);assert.equal(f.posts,0);assert.equal(f.states.size,0);
});
test('invoice object mapping, duplicate delivery, durable lease namespace',async()=>{
 const f=fixture();assert.equal((await talentWebhook(request(),f.deps)).status,200);assert.equal(f.posts,1);
 assert.equal((await talentWebhook(request(),f.deps)).status,200);assert.equal(f.posts,1);assert.equal(f.states.get('talent-test:evt_fixture'),'processed');
});
test('transient failures return retry and release lease, subsequent delivery succeeds',async()=>{
 const f=fixture();f.setFail(true);assert.equal((await talentWebhook(request(),f.deps)).status,503);
 assert.equal(f.states.get('talent-test:evt_fixture'),'retry');f.setFail(false);assert.equal((await talentWebhook(request(),f.deps)).status,200);assert.equal(f.posts,1);
});
test('busy events retry; missing TEST setup cannot process any event',async()=>{
 const f=fixture();f.states.set('talent-test:evt_fixture','busy');assert.equal((await talentWebhook(request(),f.deps)).status,503);
 assert.equal((await talentWebhook(request(),{...f.deps,stripe:()=>{throw Error('unavailable')}})).status,503);
 assert.equal((await talentWebhook(request(),{...f.deps,secret:()=>undefined})).status,503);
});

test('live webhook uses its own namespace and rejects sandbox events before claiming',async()=>{
 const f=fixture(true);assert.equal((await talentWebhook(request('evt_sandbox','invoice.paid',false),f.deps)).status,400);assert.equal(f.states.size,0);
 assert.equal((await talentWebhook(request('evt_live','invoice.paid',true),f.deps)).status,200);assert.equal(f.posts,1);assert.equal(f.states.get('talent-live:evt_live'),'processed');
 assert.equal((await talentWebhook(request('evt_live','invoice.paid',true),f.deps)).status,200);assert.equal(f.posts,1);
});

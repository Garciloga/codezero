import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {customerCommercialSummary} from '../lib/crm-customer-commercial.ts';

const now=Date.parse('2026-11-07T18:00:00.000Z');
const contract={plan_name:'Empresa',seat_limit:5,active:true,valid_until:'2026-12-12T18:00:00.000Z'};
const input=(patch={})=>({
 contract,assignedSeats:4,enabledMembers:3,now,
 entitlements:[{entitlement_key:'time_tracking',active:true,seat_limit:5,valid_until:'2026-12-15T12:00:00Z',sources:['contract']},
 {entitlement_key:'inactive_feature',active:false,seat_limit:5,valid_until:null,sources:[]}],
 subscriptions:[{module_key:'time_off',status:'active',quantity:5,livemode:true,current_period_end:'2026-12-12T18:00:00Z',cancel_at_period_end:false},
 {module_key:'time_off_test',status:'active',quantity:5,livemode:false,current_period_end:null,cancel_at_period_end:false}],
 receipts:[
  {stripe_invoice_id:'in_live_1',amount_paid_cents:20000,currency:'mxn',received_at:'2026-11-03T10:00:00Z',livemode:true,entitlements_granted:true,paid_period_end:'2026-12-03T10:00:00Z'},
  {stripe_invoice_id:'in_test_1',amount_paid_cents:99999,currency:'mxn',received_at:'2026-11-04T10:00:00Z',livemode:false,entitlements_granted:true,paid_period_end:null},
  {stripe_invoice_id:'in_live_notgranted',amount_paid_cents:25000,currency:'mxn',received_at:'2026-11-06T10:00:00Z',livemode:true,entitlements_granted:false,paid_period_end:null},
 ],...patch
});
test('contracted, assigned and active members are distinct, not billed inference',()=>{
 const r=customerCommercialSummary(input());
 assert.equal(r.contractHealth,'active');
 assert.equal(r.contractedSeats,5);assert.equal(r.assignedSeats,4);
 assert.equal(r.enabledMembers,3);assert.equal(r.availableSeats,1);
 assert.equal(r.overallocatedSeats,0);
 assert.equal(r.enabledModules.length,1);
 assert.equal(r.liveModuleSubscriptions.length,1);
});
test('live granted receipt is the only positive historical payment evidence',()=>{
 const r=customerCommercialSummary(input());
 assert.equal(r.hasPaymentEvidence,true);
 assert.equal(r.latestLivePaidReceipt?.stripe_invoice_id,'in_live_1');
 assert.equal(r.qualifyingLiveReceiptsShown,1);
});
test('test, zero payment and ungranted receipts never prove a paid contract',()=>{
 const x=input({receipts:[
 {stripe_invoice_id:'in_zero',amount_paid_cents:0,currency:'mxn',received_at:'2026-11-03T10:00:00Z',livemode:true,entitlements_granted:true,paid_period_end:null},
 {stripe_invoice_id:'in_test',amount_paid_cents:500,currency:'mxn',received_at:'2026-11-06T10:00:00Z',livemode:false,entitlements_granted:true,paid_period_end:null},
 {stripe_invoice_id:'in_ungranted',amount_paid_cents:500,currency:'mxn',received_at:'2026-11-06T10:00:00Z',livemode:true,entitlements_granted:false,paid_period_end:null},
 ]});
 const r=customerCommercialSummary(x);
 assert.equal(r.hasPaymentEvidence,false);
 assert.equal(r.latestLivePaidReceipt,null);
});
test('duplicate invoice evidence cannot inflate receipt count',()=>{
 const same=input().receipts[0];
 const r=customerCommercialSummary(input({receipts:[same,{...same,received_at:'2026-11-07T10:00:00Z'}]}));
 assert.equal(r.qualifyingLiveReceiptsShown,1);
});
test('overallocated and expired contracts remain visible for intervention',()=>{
 const r=customerCommercialSummary(input({assignedSeats:7,contract:{...contract,valid_until:'2026-11-07T17:59:00.000Z'}}));
 assert.equal(r.contractHealth,'expired');
 assert.equal(r.availableSeats,0);assert.equal(r.overallocatedSeats,2);
 assert.equal(customerCommercialSummary(input({contract:null})).contractHealth,'unknown');
 assert.equal(customerCommercialSummary(input({contract:{...contract,active:false}})).contractHealth,'inactive');
 assert.equal(customerCommercialSummary(input({contract:{...contract,valid_until:'2026-11-17T18:00:00Z'}})).contractHealth,'due_soon');
});
test('owner-only server scope is retained and all commercial sources are filtered by organization',()=>{
 const page=readFileSync(new URL('../app/admin/direccion/clientes/[accountId]/page.tsx',import.meta.url),'utf8');
 for(const token of [
  "role!=='owner'","await supportSession()","createAdminSupabase()",
  "from('organization_module_entitlements')",
  "from('organization_module_subscriptions')",
  "from('enterprise_live_payment_receipts')",
  ".eq('organization_id',a.organization_id)",
  ".eq('livemode',true)",
  "crm-owner-ui","crm-kpis","crm-card",
  'Pago no acreditado en esta fuente',
  "organizationAlerts",
  ".eq('organization_id',a.organization_id).is('resolved_at',null)",
  "ALERT_LABELS[x.kind as AlertKind]",
  "const combined=new Map(",

 ])assert.ok(page.includes(token),token);
 assert.ok(!page.includes('stripe.checkout.sessions.create'));
 assert.ok(!page.includes('stripe.paymentIntents.create'));
});

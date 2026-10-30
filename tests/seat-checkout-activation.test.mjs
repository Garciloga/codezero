import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertPaidSeatCheckoutActivation} from '../lib/seat-checkout-activation.mjs';

const orderId='11111111-1111-4111-8111-111111111111';
const userId='22222222-2222-4222-8222-222222222222';
const orgId='33333333-3333-4333-8333-333333333333';
const subId='sub_qa_seat_audit',customer='cus_qa_seat_audit';
const session={mode:'subscription',payment_status:'paid',livemode:true,subscription:subId,
 customer,client_reference_id:userId,metadata:{user_id:userId,garciloga_seat_order:orderId}};
const subscription={id:subId,customer,livemode:true,status:'active',
 metadata:{user_id:userId,garciloga_seat_order:orderId}};
const order={id:orderId,requester_id:userId,organization_id:orgId,stripe_subscription_id:subId,
 stripe_customer_id:customer,status:'active'};
const contract={organization_id:orgId,reference:subId,active:true};

test('paid seat Checkout is acknowledged only after its order and contract persisted',()=>{
 assert.doesNotThrow(()=>assertPaidSeatCheckoutActivation(session,subscription,order,contract));
 const fail=(s=session,p=subscription,o=order,c=contract)=>
   assert.throws(()=>assertPaidSeatCheckoutActivation(s,p,o,c),/SEAT_CHECKOUT_ACTIVATION_NOT_PERSISTED/);
 fail(session,subscription,null,contract);
 fail(session,subscription,order,null);
 fail(session,subscription,{...order,organization_id:null},contract);
 fail(session,subscription,{...order,status:'pending'},contract);
 fail(session,subscription,{...order,stripe_subscription_id:null},contract);
 fail(session,subscription,{...order,requester_id:'different'},contract);
 fail(session,subscription,{...order,stripe_customer_id:'cus_other'},contract);
 fail(session,subscription,order,{...contract,active:false});
 fail(session,subscription,order,{...contract,reference:'sub_other'});
 fail(session,subscription,order,{...contract,organization_id:'different'});
 fail(session,{...subscription,id:'sub_old'},order,contract);
 fail(session,{...subscription,status:'past_due'},order,contract);
 fail({...session,payment_status:'unpaid'},subscription,order,contract);
 fail({...session,client_reference_id:'different'},subscription,order,contract);
 fail({...session,livemode:false},subscription,order,contract);
 fail(session,{...subscription,metadata:{...subscription.metadata,user_id:'other'}},order,contract);
});

test('webhook validates every paid seat Checkout before discount capture or success ACK',()=>{
 const source=readFileSync('app/api/stripe/webhook/route.ts','utf8');
 const begin=source.indexOf("if (session.metadata?.garciloga_seat_order && session.payment_status === 'paid')");
 const check=source.indexOf('assertPaidSeatCheckoutActivation(session,subscription,paidOrder,paidContract)',begin);
 const discount=source.indexOf('const reservationId=session.metadata?.p0_discount_reservation_id;',begin);
 const success=source.lastIndexOf('await finishStripeEvent(admin,event.id,lease.token,true)');
 assert.ok(begin>0&&check>begin&&discount>check&&success>discount);
 assert.match(source.slice(begin,check),/if\(!seatSynced\)throw Error\('SEAT_CHECKOUT_ORDER_NOT_FOUND'\)/);
 assert.match(source.slice(begin,check),/\.from\('organization_contracts'\)/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {processSignedV21Risk} from '../lib/commercial/pricing-360-v21-live-risk.mjs';

const empty = () => ({has_more:false,data:[]});
function fixture(type = 'charge.refunded') {
  const reference = {
    chargeId:'ch_fixture',invoiceId:'in_fixture',orderId:'orderFixture',
    customerId:'cus_fixture',paymentIntentId:'pi_fixture',paidCents:34220,
  };
  const charge = {
    id:'ch_fixture',livemode:true,payment_intent:'pi_fixture',customer:'cus_fixture',
    currency:'mxn',captured:true,paid:true,amount_captured:34220,
  };
  const env = {
    VERCEL_ENV:'production',CODEZERO_ENVIRONMENT:'production',
    NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co',
    GARCILOGA_PRICING_V21_LIVE_WEBHOOK:'1',STRIPE_SECRET_KEY:'rk_live_fixture',
  };
  const state = {refunds:empty(),disputes:empty(),payments:empty(),charge,submitted:[]};
  const event = {
    type,id:'evt_fixture',created:1795683193,livemode:true,data:{
      object:type === 'charge.refunded' ? {id:'ch_fixture'} : {
        id:type.startsWith('refund.') ? 're_fixture' : 'du_fixture',charge:'ch_fixture',
      },
    },
  };
  const input = {event,env,stripe:{
    charges:{retrieve:async () => state.charge},
    refunds:{list:async () => state.refunds},
    disputes:{list:async () => state.disputes},
    invoicePayments:{list:async () => state.payments},
  },findReceipt:async () => reference,commit:async data => {
    state.submitted.push(data);
    return {outcome:'recorded',orderId:reference.orderId,invoiceId:reference.invoiceId};
  }};
  return {input,state};
}

const refund = (amount,status = 'succeeded') => ({
  id:'re_fixture',amount,status,charge:'ch_fixture',currency:'mxn',livemode:true,
});
const dispute = status => ({
  id:'du_fixture',status,charge:'ch_fixture',currency:'mxn',livemode:true,
});

test('identifies partial and full settled refunds by immutable charge ID with no metadata',async () => {
  for (const amount of [200,34220]) {
    const {input,state} = fixture('refund.updated');
    state.refunds.data = [refund(amount),{...refund(900,'pending'),id:'re_pending'}];
    assert.equal(await processSignedV21Risk(input),true);
    assert.equal(state.submitted[0].refundedCents,amount);
    assert.equal(state.submitted[0].signatureVerified,true);
    assert.equal(state.submitted[0].hasOpenDispute,false);
  }
});

test('uses current dispute status for old deliveries and allows SQL to reconcile a won dispute',async () => {
  for (const [status,open,lost] of [['under_review',true,false],['won',false,false],['lost',false,true]]) {
    const {input,state} = fixture('charge.dispute.created');
    state.disputes.data = [dispute(status)];
    assert.equal(await processSignedV21Risk(input),true);
    assert.equal(state.submitted[0].hasOpenDispute,open);
    assert.equal(state.submitted[0].hasLostDispute,lost);
  }
});

test('routes unrelated charges back to legacy and retries an owned charge when its receipt is delayed',async () => {
  const {input,state} = fixture();
  input.findReceipt = async () => null;
  assert.equal(await processSignedV21Risk(input),false);
  state.payments.data = [{
    invoice:'in_fixture',livemode:true,payment:{type:'payment_intent',payment_intent:'pi_fixture'},
  }];
  input.stripe.invoices = {retrieve:async () => ({
    id:'in_fixture',livemode:true,customer:'cus_fixture',
    lines:{data:[{pricing:{price_details:{price:'price_1UfzeZ2M1CexOW4ywiirVng4'}}}]},
  })};
  await assert.rejects(processSignedV21Risk(input), /V21_RISK_RECEIPT_PENDING/);
  assert.equal(state.submitted.length,0);
});

test('rejects mismatched charge, currency, refund and incomplete evidence before writing',async () => {
  const tamperers = [
    state => {state.charge.customer = 'cus_other';},
    state => {state.charge.payment_intent = 'pi_other';},
    state => {state.charge.currency = 'usd';},
    state => {state.refunds.has_more = true;},
    state => {state.refunds.data = [refund(34221)];},
    state => {state.refunds.data = [{...refund(200),charge:'ch_other'}];},
    state => {state.refunds.data = [refund(200),refund(200)];},
    state => {state.disputes.data = [dispute('unknown')];},
  ];
  for (const tamper of tamperers) {
    const {input,state} = fixture();
    tamper(state);
    await assert.rejects(processSignedV21Risk(input), /V21_RISK_/);
    assert.equal(state.submitted.length,0);
  }
});

test('a disabled or Test input never reaches the receipt store or Stripe',async () => {
  const {input} = fixture();
  input.findReceipt = async () => {throw Error('UNEXPECTED_IO');};
  assert.equal(await processSignedV21Risk({...input,event:{...input.event,livemode:false}}),false);
  input.env.GARCILOGA_PRICING_V21_LIVE_WEBHOOK = '0';
  assert.equal(await processSignedV21Risk(input),false);
  input.event.data.object.metadata = {scope:'garciloga_pricing_v2_1_live'};
  await assert.rejects(processSignedV21Risk(input), /V21_LIVE_DISABLED/);
});

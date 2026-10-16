import test from 'node:test';import assert from 'node:assert/strict';
import {validatedInvoiceChargeLink} from '../lib/stripe-invoice-charge.ts';
const i={id:'in_qa123',customer:'cus_qa123',currency:'mxn',status:'paid',amount_paid:24900};
const p={id:'inpay_qa123',invoice:'in_qa123',status:'paid',amount_paid:24900,payment:{type:'payment_intent',payment_intent:'pi_qa123'}};
const pi={id:'pi_qa123',status:'succeeded',currency:'mxn',latest_charge:'ch_qa123'};
const c={id:'ch_qa123',customer:'cus_qa123',payment_intent:'pi_qa123',currency:'mxn',paid:true,status:'succeeded',amount:24900};
test('verified invoice-payment-intent-charge linkage',()=>{
 assert.equal(validatedInvoiceChargeLink(i,p,pi,c)?.allocatedCents,24900);
 assert.equal(validatedInvoiceChargeLink(i,p,pi,c)?.bankSettled,false);
});
test('wrong owner, intent, currency, and amount fail closed',()=>{
 assert.equal(validatedInvoiceChargeLink(i,p,pi,{...c,customer:'cus_other'}),null);
 assert.equal(validatedInvoiceChargeLink(i,p,{...pi,latest_charge:'ch_other'},c),null);
 assert.equal(validatedInvoiceChargeLink(i,{...p,amount_paid:24901},pi,c),null);
 assert.equal(validatedInvoiceChargeLink(i,p,pi,{...c,currency:'usd'}),null);
});
import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyStandardMxRenewalTax} from '../lib/billing/stripe-test-renewal-tax.ts';

const org='f9320ea2-b35c-42fa-89de-e133ebba6ed7';
const sub='sub_invoice7654321',due='2026-10-15T00:00:00.000Z';
const policy={kind:'mx_standard_iva_16',organizationId:org,subscriptionId:sub,
 periodStart:due,currency:'mxn',rateBasisPoints:1600,approvedByBackend:true,
 validFrom:'2026-10-01T00:00:00.000Z',validUntil:'2026-11-01T00:00:00.000Z'};
const paid={organizationId:org,subscriptionId:sub,periodStart:due,
 paidBaseCents:124500,paidTaxCents:19920,verifiedAt:'2026-10-16T12:00:00.000Z'};
const verify=(p=policy,i=paid)=>verifyStandardMxRenewalTax(p,i);
const error=(p,i,code)=>assert.throws(()=>verify(p,i),{message:code});
test('five Starter seats at MXN 249 yield MXN 199.20 IVA, separately',()=>{
 const a=verify();assert.equal(a.taxRateBasisPoints,1600);
 assert.equal(a.taxableBaseCents,124500);assert.equal(a.expectedIvaCents,19920);
 assert.equal(a.requiresCfdiVerification,true);assert.equal(a.mayIssueCfdi,false);
 assert.equal(Object.isFrozen(a),true);
});
test('seven Pro seats at MXN 699 yield MXN 782.88 standard IVA',()=>{
 const a=verify(policy,{...paid,paidBaseCents:489300,paidTaxCents:78288});
 assert.equal(a.expectedIvaCents,78288);
});
test('VAT rounding uses integer cents at the approved rate',()=>{
 const a=verify(policy,{...paid,paidBaseCents:101,paidTaxCents:16});
 assert.equal(a.expectedIvaCents,16);
 error(policy,{...paid,paidBaseCents:101,paidTaxCents:17},'BILLING_PAID_IVA_MISMATCH');
});
test('zero IVA cannot pass for an ordinary 16% taxable renewal',()=>{
 error(policy,{...paid,paidTaxCents:0},'BILLING_PAID_IVA_MISMATCH');
});
test('unreviewed fiscal treatment never defaults to 16 or 0 percent',()=>{
 for(const p of [null,{...policy,approvedByBackend:false},
  {...policy,rateBasisPoints:0},{...policy,rateBasisPoints:800},
  {...policy,kind:'mx_exempt'},{...policy,currency:'usd'}])
  error(p,paid,'BILLING_TAX_POLICY_REVIEW_REQUIRED');
});
test('tax policy is bound to exact organization, subscription and period',()=>{
 for(const p of [{...policy,organizationId:'f9320ea2-b35c-42fa-89de-e133ebba6ed8'},
  {...policy,subscriptionId:'sub_other7654321'},
  {...policy,periodStart:'2026-11-15T00:00:00.000Z'},
  {...policy,periodStart:'not-a-date'}])
  error(p,paid,'BILLING_TAX_POLICY_OWNER_MISMATCH');
});
test('backend cannot pass an invalid or missing tenant reference',()=>{
 error({...policy,organizationId:'not-uuid'},paid,'BILLING_TAX_POLICY_OWNER_MISMATCH');
 error({...policy,subscriptionId:'fake'},paid,'BILLING_TAX_POLICY_OWNER_MISMATCH');
});
test('negative, fractional, NaN or non-integer financial amounts fail closed',()=>{
 for(const cents of [-1,0,1.5,NaN,Infinity]){
  error(policy,{...paid,paidBaseCents:cents},'BILLING_TAX_AMOUNT_INVALID');
 }
 for(const cents of [-1,4.5,NaN,Infinity]){
  error(policy,{...paid,paidTaxCents:cents},'BILLING_TAX_AMOUNT_INVALID');
 }
});
test('tax cents must match computed VAT exactly and not a plausible arbitrary amount',()=>{
 for(const cents of [19919,19921,0,20000])
  error(policy,{...paid,paidTaxCents:cents},'BILLING_PAID_IVA_MISMATCH');
});


test('a fiscal approval that expired before webhook verification is rejected',()=>{
 error({...policy,validUntil:'2026-10-16T12:00:00.000Z'},paid,'BILLING_TAX_POLICY_EXPIRED_OR_NOT_EFFECTIVE');
 error({...policy,validUntil:'2026-10-16T11:59:59.000Z'},paid,'BILLING_TAX_POLICY_EXPIRED_OR_NOT_EFFECTIVE');
});
test('future policy cannot backdate the paid service period',()=>{
 error({...policy,validFrom:'2026-10-15T00:00:00.001Z'},paid,'BILLING_TAX_POLICY_EXPIRED_OR_NOT_EFFECTIVE');
 error({...policy,validFrom:'2026-10-16T00:00:00.000Z'},paid,'BILLING_TAX_POLICY_EXPIRED_OR_NOT_EFFECTIVE');
});
test('invalid periods and reverse tax approval windows fail closed',()=>{
 for(const p of [
  {...policy,validFrom:'invalid'},
  {...policy,validUntil:'2099-02-30T00:00:00.000Z'},
  {...policy,validFrom:policy.validUntil},
  {...policy,validFrom:'2026-11-20T00:00:00.000Z',validUntil:'2026-10-01T00:00:00.000Z'}
 ])error(p,paid,'BILLING_TAX_POLICY_EXPIRED_OR_NOT_EFFECTIVE');
 error(policy,{...paid,verifiedAt:'not-a-date'},'BILLING_TAX_POLICY_EXPIRED_OR_NOT_EFFECTIVE');
});
test('boundary case: policy begins at due date and remains current for verification',()=>{
 const p={...policy,validFrom:due};
 const r=verify(p,paid);
 assert.equal(r.taxPolicyValidUntil,p.validUntil);
 assert.equal(r.mayIssueCfdi,false);
});

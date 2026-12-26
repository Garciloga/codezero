import test from 'node:test';
import assert from 'node:assert/strict';
import {
 verifyEnterpriseQaV2SeatInvoice,qaV2SeatInvoiceMetadata,qaV2MetadataConsistent,
 qaV2WebhookOrderDecision,QA_V2_SEAT_CHANGE_TYPE
} from '../lib/enterprise-qa-v2-seat-invoice-policy.ts';
import {
 qaV2RequestStatus,qaV2HasOpenRequest,qaV2Inconsistencies,qaRemainingTerm,
 qaEstimatedIncreaseCents,qaInitialContract,qaApplyContractEvent,qaAccessSeatsAt
} from '../lib/enterprise-qa-v2-seat-lifecycle.ts';

const now=Date.parse('2026-11-06T12:00:00Z');
const identity={
 organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6048',
 quoteId:'dac91a37-5e70-4a9d-94d4-d282cf2c4d84',quoteRevision:4,
 requestId:'3ee1c287-6a4e-4e29-b952-d7b67361c136',
 subscriptionId:'sub_ContractAnnual1',sequence:2,oldSeats:8,newSeats:12,
 annualInvoiceId:'in_Annual1',predecessorInvoiceId:'in_Upgrade1'
};
const sec=iso=>Math.floor(Date.parse(iso)/1000);
const good=()=>({
 identity:{...identity},eventId:'evt_V2Paid1',invoiceId:'in_Upgrade2',
 livemode:false,currency:'mxn',billingReason:'subscription_update',
 invoiceStatus:'paid',collectionMethod:'charge_automatically',paidOutOfBand:false,
 amountDueCents:14000,amountPaidCents:14000,amountRemainingCents:0,
 subtotalCents:14000,taxCents:0,automaticTaxStatus:null,hasDiscounts:false,
 paymentIntentId:'pi_V2Paid1',paymentIntentStatus:'succeeded',
 paymentIntentAmountReceivedCents:14000,paymentIntentLivemode:false,
 paymentIntentCurrency:'mxn',
 eventCreatedEpochSec:sec('2026-11-06T11:00:05Z'),
 invoicePaidAtEpochSec:sec('2026-11-06T11:00:00Z'),
 reservedAtEpochMs:Date.parse('2026-11-06T10:59:00Z'),
 ownerReviewedAtEpochMs:Date.parse('2026-11-05T12:00:00Z'),
 predecessorPaidAtEpochMs:Date.parse('2026-08-01T12:00:00Z'),
 paidThroughEpochMs:Date.parse('2027-03-01T00:00:00Z'),
 expectedProviderCents:16000,signatureVerified:true
});
const code=(fn,c)=>assert.throws(fn,e=>e.message===c);

test('v2 invoice: fully paid, charged, chained evidence produces receipt',()=>{
 const r=verifyEnterpriseQaV2SeatInvoice(good(),now);
 assert.equal(r.evidenceKind,'seat_increase_v2_paid_test');
 assert.equal(r.sequence,2);assert.equal(r.paidCents,14000);
 assert.equal(r.grantsEntitlements,false);assert.equal(r.liveCharge,false);
 assert.equal(r.createsCharge,false);
});
test('v2 invoice: invoice.paid without real payment is rejected',()=>{
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),paidOutOfBand:true},now),'QA_V2_INVOICE_PAID_OUT_OF_BAND');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),paymentIntentId:null,paymentIntentStatus:null},now),'QA_V2_INVOICE_PAYMENT_NOT_PROVEN');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),paymentIntentStatus:'processing'},now),'QA_V2_INVOICE_PAYMENT_NOT_PROVEN');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),paymentIntentAmountReceivedCents:13999},now),'QA_V2_INVOICE_PAYMENT_NOT_PROVEN');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),signatureVerified:false},now),'QA_V2_INVOICE_SIGNATURE_REQUIRED');
});
test('v2 invoice: partial, inconsistent, over-reservation and live rejected',()=>{
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),amountPaidCents:7000,amountRemainingCents:7000},now),'QA_V2_INVOICE_PARTIAL_OR_INCONSISTENT');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),hasDiscounts:true},now),'QA_V2_INVOICE_PARTIAL_OR_INCONSISTENT');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),expectedProviderCents:13000},now),'QA_V2_INVOICE_EXCEEDS_RESERVATION');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),livemode:true},now),'QA_V2_INVOICE_LIVE_FORBIDDEN');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),paymentIntentLivemode:true},now),'QA_V2_INVOICE_LIVE_FORBIDDEN');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),invoiceStatus:'open'},now),'QA_V2_INVOICE_PROVIDER_STATUS_INVALID');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),taxCents:1000,subtotalCents:13000},now),'QA_V2_INVOICE_TAX_NOT_VERIFIED');
});
test('v2 invoice: chronology and predecessor binding enforced',()=>{
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),invoiceId:'in_Upgrade1'},now),'QA_V2_INVOICE_IDENTITY_INVALID');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),invoicePaidAtEpochSec:sec('2026-11-06T10:00:00Z')},now),'QA_V2_INVOICE_CHRONOLOGY_INVALID');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),predecessorPaidAtEpochMs:Date.parse('2026-11-05T13:00:00Z')},now),'QA_V2_INVOICE_CHRONOLOGY_INVALID');
 code(()=>verifyEnterpriseQaV2SeatInvoice({...good(),paidThroughEpochMs:Date.parse('2026-11-06T10:00:00Z')},now),'QA_V2_INVOICE_CHRONOLOGY_INVALID');
});
test('v2 metadata: exact binding, absent tolerated, v1/tampered mismatch',()=>{
 const m={type:'enterprise_modular_test',...qaV2SeatInvoiceMetadata(identity)};
 assert.equal(m.seat_change_type,QA_V2_SEAT_CHANGE_TYPE);
 assert.equal(qaV2MetadataConsistent(m,identity),'bound');
 assert.equal(qaV2MetadataConsistent({type:'enterprise_modular_test'},identity),'absent');
 assert.equal(qaV2MetadataConsistent({...m,requested_seats:'13'},identity),'mismatch');
 assert.equal(qaV2MetadataConsistent({...m,seat_change_type:'enterprise_modular_test_seat_amendment'},identity),'mismatch');
 assert.equal(qaV2MetadataConsistent({type:'enterprise_modular_test',seat_change_type:'enterprise_modular_test_seat_amendment',seat_change_request_id:'0a0e6b8c-1f2d-4c3b-9a8e-7d6c5b4a3f21'},identity),'absent');
 assert.equal(qaV2MetadataConsistent({type:'other'},identity),'mismatch');
 assert.equal(qaV2MetadataConsistent(null,identity),'mismatch');
 assert.throws(()=>qaV2SeatInvoiceMetadata({...identity,newSeats:8}));
});
test('v2 webhook ordering: record, duplicate, defer and stale',()=>{
 assert.equal(qaV2WebhookOrderDecision({sequence:2,latestSignedSequence:1,alreadyRecordedForRequest:false}),'record');
 assert.equal(qaV2WebhookOrderDecision({sequence:2,latestSignedSequence:2,alreadyRecordedForRequest:true}),'duplicate');
 assert.equal(qaV2WebhookOrderDecision({sequence:4,latestSignedSequence:2,alreadyRecordedForRequest:false}),'defer_until_predecessor');
 assert.equal(qaV2WebhookOrderDecision({sequence:2,latestSignedSequence:3,alreadyRecordedForRequest:false}),'stale_conflict');
});
test('request status and inconsistency alerts',()=>{
 const base={requestId:identity.requestId,submittedAt:'2026-11-06T11:59:30Z',review:null,reservation:null,receipt:null};
 assert.equal(qaV2RequestStatus(base,now),'enviada');
 assert.equal(qaV2RequestStatus({...base,submittedAt:'2026-11-05T00:00:00Z'},now),'pendiente_revision');
 const approved={...base,review:{kind:'approve_for_qa_review',reviewedAt:'2026-11-06T11:59:40Z'}};
 assert.equal(qaV2RequestStatus(approved,now),'aprobada');
 assert.equal(qaV2RequestStatus({...base,review:{kind:'reject',reviewedAt:'2026-11-06T11:59:40Z'}},now),'rechazada');
 const reserved={...approved,reservation:{reservedAt:'2026-11-06T11:59:50Z'}};
 assert.equal(qaV2RequestStatus(reserved,now),'en_conciliacion');
 assert.equal(qaV2RequestStatus({...reserved,receipt:{invoiceId:'in_X',recordedAt:'2026-11-06T12:00:00Z'}},now),'pagada');
 assert.equal(qaV2HasOpenRequest(['pagada','rechazada']),false);
 assert.equal(qaV2HasOpenRequest(['pagada','aprobada']),true);
 assert.deepEqual(qaV2Inconsistencies({...base,receipt:{invoiceId:'in_X',recordedAt:''}},now),['RECEIPT_WITHOUT_RESERVATION']);
 assert.ok(qaV2Inconsistencies({...reserved,reservation:{reservedAt:'2026-11-04T00:00:00Z'},review:{kind:'approve_for_qa_review',reviewedAt:'2026-11-03T00:00:00Z'}},now).includes('STALE_RECONCILIATION'));
});
test('estimate stays within commercial cap and remaining term',()=>{
 const t=qaRemainingTerm(Date.parse('2027-05-06T12:00:00Z'),Date.parse('2026-05-06T12:00:00Z'),now);
 assert.ok(t.fraction>0.49&&t.fraction<0.51);
 assert.equal(qaEstimatedIncreaseCents({addedSeats:4,monthlySeatCents:4000,remainingFraction:0.5}),96000);
 assert.throws(()=>qaEstimatedIncreaseCents({addedSeats:4,monthlySeatCents:8001,remainingFraction:0.5}));
});
test('contract continuity: 5→8→12, renewal 12, year-2 increase, decrease, cancel',()=>{
 const t0=Date.parse('2026-01-01T00:00:00Z'),d=86400000;
 let s=qaInitialContract(5,'in_Annual1',t0);
 assert.throws(()=>qaInitialContract(4,'in_X',t0),/MINIMUM/);
 s=qaApplyContractEvent(s,{kind:'increase_paid',invoiceId:'in_Up1',newSeats:8,at:t0+60*d,approvedByOwner:true});
 // webhook replay is idempotent
 assert.deepEqual(qaApplyContractEvent(s,{kind:'increase_paid',invoiceId:'in_Up1',newSeats:8,at:t0+61*d,approvedByOwner:true}),s);
 // pending/failed payment never grants seats
 const failed=qaApplyContractEvent(s,{kind:'increase_payment_failed',at:t0+90*d});
 assert.equal(failed.accessSeats,8);assert.equal(failed.paymentState,'failed');
 s=qaApplyContractEvent(s,{kind:'increase_paid',invoiceId:'in_Up2',newSeats:12,at:t0+120*d,approvedByOwner:true});
 assert.equal(s.sequence,2);assert.equal(s.accessSeats,12);
 assert.throws(()=>qaApplyContractEvent(s,{kind:'increase_paid',invoiceId:'in_Up3',newSeats:14,at:t0+130*d,approvedByOwner:false}),/OWNER_APPROVAL/);
 assert.throws(()=>qaApplyContractEvent(s,{kind:'renewal_paid',invoiceId:'in_R1',seats:12,at:t0+200*d,ownerRenewalApproval:true}),/TOO_EARLY/);
 assert.throws(()=>qaApplyContractEvent(s,{kind:'renewal_paid',invoiceId:'in_R1',seats:5,at:t0+360*d,ownerRenewalApproval:true}),/SEATS_MISMATCH/);
 s=qaApplyContractEvent(s,{kind:'renewal_paid',invoiceId:'in_R1',seats:12,at:t0+360*d,ownerRenewalApproval:true});
 assert.equal(s.year,2);assert.equal(s.paidSeats,12);assert.equal(s.sequence,0);
 s=qaApplyContractEvent(s,{kind:'increase_paid',invoiceId:'in_Y2Up1',newSeats:15,at:t0+400*d,approvedByOwner:true});
 assert.equal(s.accessSeats,15);
 // decrease: no refund, no early revocation, effective at renewal
 s=qaApplyContractEvent(s,{kind:'decrease_requested',seats:10,at:t0+500*d,approvedByOwner:true});
 assert.equal(s.accessSeats,15);assert.equal(qaAccessSeatsAt(s,t0+600*d),15);
 assert.throws(()=>qaApplyContractEvent(s,{kind:'decrease_requested',seats:4,at:t0+500*d,approvedByOwner:true}),/DECREASE_INVALID/);
 const renewed=qaApplyContractEvent(s,{kind:'renewal_paid',invoiceId:'in_R2',seats:10,at:t0+720*d,ownerRenewalApproval:true});
 assert.equal(renewed.paidSeats,10);assert.equal(renewed.year,3);
 // cancellation at period end keeps access until term end, blocks renewal
 const c=qaApplyContractEvent(s,{kind:'cancel_at_period_end',at:t0+500*d,approvedByOwner:true});
 assert.equal(qaAccessSeatsAt(c,t0+700*d),15);
 assert.equal(qaAccessSeatsAt(c,c.termEndsAt+1),0);
 assert.throws(()=>qaApplyContractEvent(c,{kind:'renewal_paid',invoiceId:'in_R2',seats:10,at:t0+720*d,ownerRenewalApproval:true}),/CANCELLED/);
 assert.throws(()=>qaApplyContractEvent(c,{kind:'increase_paid',invoiceId:'in_Z',newSeats:20,at:t0+510*d,approvedByOwner:true}),/CANCELLATION/);
});

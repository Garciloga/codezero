/** Stripe TEST links; dry-run by default, --apply-qa writes exclusively to QA. */
import Stripe from 'stripe';
import {createClient} from '@supabase/supabase-js';
import {validatedInvoiceChargeLink} from '../lib/stripe-invoice-charge.ts';
import {validatedRefundChargeLink} from '../lib/stripe-refund-charge.ts';
const args=process.argv.slice(2),apply=args.includes('--apply-qa');
if(args.some(a=>!['--apply-qa','--dry-run'].includes(a))||args.length>1)throw Error('INVALID_MODE');
const key=process.env.STRIPE_TEST_SECRET_KEY;
if(!key?.startsWith('sk_test_'))throw Error('STRIPE_TEST_KEY_REQUIRED');
const qa='https://lfbviwinvgcydgcpfezp.supabase.co';
if(apply&&(process.env.CODEZERO_ENVIRONMENT!=='sandbox'||
 process.env.NEXT_PUBLIC_SUPABASE_URL!==qa||!process.env.SUPABASE_SECRET_KEY))
 throw Error('QA_ONLY_WRITE_GUARD');
const stripe=new Stripe(key),invoiceLinks=[],refundLinks=[];
const invoices=await stripe.invoices.list({status:'paid',limit:100});
if(invoices.has_more)throw Error('INVOICE_PAGINATION_INCOMPLETE');
for(const invoice of invoices.data){
 const payments=await stripe.invoicePayments.list({invoice:invoice.id,limit:100});
 if(payments.has_more)throw Error('INVOICE_PAYMENT_PAGINATION_INCOMPLETE');
 for(const p of payments.data){
  if(p.status!=='paid'||p.payment.type!=='payment_intent')continue;
  const piId=typeof p.payment.payment_intent==='string'?p.payment.payment_intent:p.payment.payment_intent?.id;
  if(!piId)throw Error('INVOICE_INTENT_MISSING');
  const intent=await stripe.paymentIntents.retrieve(piId);
  const chargeId=typeof intent.latest_charge==='string'?intent.latest_charge:intent.latest_charge?.id;
  if(!chargeId)throw Error('INVOICE_CHARGE_MISSING');
  const charge=await stripe.charges.retrieve(chargeId);
  const row=validatedInvoiceChargeLink({
   id:invoice.id,customer:typeof invoice.customer==='string'?invoice.customer:invoice.customer?.id??null,
   status:invoice.status??'',currency:invoice.currency,amount_paid:invoice.amount_paid
  },{
   id:p.id,invoice:typeof p.invoice==='string'?p.invoice:p.invoice?.id??'',
   status:p.status,amount_paid:p.amount_paid,
   payment:{type:p.payment.type,payment_intent:piId}
  },{
   id:intent.id,status:intent.status,currency:intent.currency,latest_charge:chargeId
  },{
   id:charge.id,customer:typeof charge.customer==='string'?charge.customer:charge.customer?.id??null,
   payment_intent:typeof charge.payment_intent==='string'?charge.payment_intent:charge.payment_intent?.id??null,
   currency:charge.currency,paid:charge.paid,status:charge.status,amount:charge.amount
  });
  if(!row)throw Error('INVOICE_CHARGE_LINK_NOT_VERIFIED');
  invoiceLinks.push(row);
 }
}
const refunds=await stripe.refunds.list({limit:100});
if(refunds.has_more)throw Error('REFUND_PAGINATION_INCOMPLETE');
for(const refund of refunds.data){
 if(refund.status!=='succeeded')continue;
 const chargeId=typeof refund.charge==='string'?refund.charge:refund.charge?.id;
 if(!chargeId)throw Error('REFUND_CHARGE_MISSING');
 const charge=await stripe.charges.retrieve(chargeId);
 const row=validatedRefundChargeLink({
  id:refund.id,charge:chargeId,amount:refund.amount,currency:refund.currency,status:refund.status
 },{
  id:charge.id,amount:charge.amount,currency:charge.currency,status:charge.status,paid:charge.paid
 });
 if(!row)throw Error('REFUND_LINK_NOT_VERIFIED');
 refundLinks.push(row);
}
if(apply){
 const db=createClient(qa,process.env.SUPABASE_SECRET_KEY,{auth:{autoRefreshToken:false,persistSession:false}});
 for(const link of invoiceLinks){
  const {data,error}=await db.rpc('finance_link_stripe_invoice_charge',{
   p_invoice_id:link.invoiceId,p_invoice_payment_id:link.invoicePaymentId,
   p_intent_id:link.paymentIntentId,p_charge_id:link.chargeId,p_amount:link.allocatedCents
  });
  if(error||data!==true)throw Error('QA_INVOICE_LINK_REJECTED');
 }
 for(const link of refundLinks){
  const {data,error}=await db.rpc('finance_link_stripe_refund_charge',{
   p_refund_id:link.refundId,p_charge_id:link.chargeId,p_amount:link.amountCents
  });
  if(error||data!==true)throw Error('QA_REFUND_LINK_REJECTED');
 }
}
console.log(JSON.stringify({stripeMode:'test',mode:apply?'applied-qa':'dry-run',
 invoices:invoiceLinks.length,refunds:refundLinks.length,bankSettled:false}));

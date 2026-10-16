/** Proven Stripe linkage; never infer paid invoice ownership from metadata alone. */
type Invoice={id:string;customer:string|null;currency:string;status:string;amount_paid:number};
type InvoicePayment={id:string;invoice:string;status:string;amount_paid:number;
 payment:{type:string;payment_intent:string|null}};
type Intent={id:string;status:string;currency:string;latest_charge:string|null};
type Charge={id:string;customer:string|null;payment_intent:string|null;currency:string;
 paid:boolean;status:string;amount:number};
const id=(v:string,re:RegExp)=>typeof v==='string'&&re.test(v);
export function validatedInvoiceChargeLink(
 invoice:Invoice,payment:InvoicePayment,intent:Intent,charge:Charge){
 if(!id(invoice.id,/^in_[A-Za-z0-9]+$/)||!id(payment.id,/^inpay_[A-Za-z0-9]+$/)||
  !id(intent.id,/^pi_[A-Za-z0-9]+$/)||!id(charge.id,/^ch_[A-Za-z0-9]+$/)||
  invoice.status!=='paid'||invoice.currency!=='mxn'||intent.currency!=='mxn'||
  charge.currency!=='mxn'||!charge.paid||charge.status!=='succeeded'||
  intent.status!=='succeeded'||payment.status!=='paid'||
  payment.invoice!==invoice.id||payment.payment.type!=='payment_intent'||
  payment.payment.payment_intent!==intent.id||intent.latest_charge!==charge.id||
  charge.payment_intent!==intent.id||!invoice.customer||
  invoice.customer!==charge.customer||
  !Number.isSafeInteger(payment.amount_paid)||payment.amount_paid<=0||
  !Number.isSafeInteger(invoice.amount_paid)||payment.amount_paid>invoice.amount_paid||
  !Number.isSafeInteger(charge.amount)||payment.amount_paid>charge.amount)return null;
 return {invoiceId:invoice.id,invoicePaymentId:payment.id,paymentIntentId:intent.id,
  chargeId:charge.id,allocatedCents:payment.amount_paid,bankSettled:false as const};
}

/** Stripe source money in integer centavos. This is NOT a CFDI nor a payout-fee ledger. */
export type StripePaidInvoiceLike={
 id:string;customer:string|{id:string}|null;currency:string;status:string|null;
 total:number;total_excluding_tax?:number|null;
 amount_paid:number;paid_out_of_band?:boolean|null;total_taxes?:Array<{amount:number}>|null
};
const cents=(value:unknown):value is number=>Number.isSafeInteger(value)&&
 typeof value==='number'&&value>=0&&value<=99999999999;
export function stripePaidInvoiceBreakdown(invoice:StripePaidInvoiceLike){
 const customerId=typeof invoice.customer==='string'?invoice.customer:invoice.customer?.id;
 if(!/^in_[A-Za-z0-9]+$/.test(invoice.id)||!customerId||!/^cus_[A-Za-z0-9]+$/.test(customerId)||
  invoice.currency!=='mxn'||invoice.status!=='paid'||!cents(invoice.total)||
  !cents(invoice.total_excluding_tax)||!cents(invoice.amount_paid)||
  !Array.isArray(invoice.total_taxes))return null;
 const tax=invoice.total_taxes.reduce((n,t)=>n+t.amount,0);
 if(!invoice.total_taxes.every(t=>cents(t.amount))||!cents(tax)||
  invoice.total_excluding_tax+tax!==invoice.total||
  invoice.amount_paid>invoice.total)return null;
 return {
  invoiceId:invoice.id,customerId,
  baseCents:invoice.total_excluding_tax,taxCents:tax,
  totalCents:invoice.total,paidCents:invoice.amount_paid,
  needsTaxReview:invoice.total>0&&tax===0,
  needsPaymentReview:invoice.paid_out_of_band===true||invoice.amount_paid!==invoice.total,
  reconciliationStatus:'pending' as const
 };
}

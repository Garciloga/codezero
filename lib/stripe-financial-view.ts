import type Stripe from 'stripe';
/** Provider amounts only. Never infer tax from a payment or apply a default jurisdiction. */
export function invoiceFinancialView(invoice:Pick<Stripe.Invoice,'id'|'created'|'currency'|'status'|'subtotal_excluding_tax'|'total_discount_amounts'|'total_taxes'|'total'|'amount_paid'|'amount_remaining'|'hosted_invoice_url'|'invoice_pdf'|'pre_payment_credit_notes_amount'|'post_payment_credit_notes_amount'>){
 return {id:invoice.id,created:new Date(invoice.created*1000).toISOString(),currency:invoice.currency,status:invoice.status,
  subtotal:invoice.subtotal_excluding_tax,discounts:(invoice.total_discount_amounts??[]).reduce((sum,d)=>sum+d.amount,0),
  taxes:invoice.total_taxes===null?null:invoice.total_taxes.reduce((sum,t)=>sum+t.amount,0),
  breakdown:(invoice.total_taxes??[]).map(t=>({amount:t.amount,behavior:t.tax_behavior,reason:t.taxability_reason,taxRate:t.tax_rate_details?.tax_rate??null})),
  total:invoice.total,paid:invoice.amount_paid,remaining:invoice.amount_remaining,
  creditsBeforePayment:invoice.pre_payment_credit_notes_amount,creditsAfterPayment:invoice.post_payment_credit_notes_amount,
  invoiceUrl:invoice.hosted_invoice_url,pdf:invoice.invoice_pdf};
}
/** Stripe minor units differ by currency. Formatting must not assume cents for JPY, etc. */
export function formatStripeAmount(amount:number|null,currency:string,locale='es-MX'){
 if(amount===null)return '—';
 const formatter=new Intl.NumberFormat(locale,{style:'currency',currency:currency.toUpperCase()});
 const digits=formatter.resolvedOptions().maximumFractionDigits??2;
 // Stripe uses two-decimal API amounts for these legacy zero-decimal currencies.
 const exponent=['isk','ugx'].includes(currency.toLowerCase())?2:digits;
 return formatter.format(amount/10**exponent);
}
/** Contracted run rate, excluding taxes, one-off items, discounts and usage-based charges.
 * Currency is kept separate. Trialing, paused, overdue and canceled contracts are excluded. */
export function recurringRunRate(subscriptions:Pick<Stripe.Subscription,'status'|'items'>[]){
 const totals=new Map<string,number>();let unsupported=0;
 for(const subscription of subscriptions){if(subscription.status!=='active')continue;
  for(const item of subscription.items.data){const p=item.price,r=p.recurring;
   if(!r||r.usage_type==='metered')continue;
   if(p.tax_behavior==='inclusive'||p.billing_scheme!=='per_unit'||p.unit_amount===null||!Number.isSafeInteger(item.quantity)||!r.interval_count){unsupported++;continue;}
   const amount=p.unit_amount*item.quantity!;
   const monthly=r.interval==='month'?amount/r.interval_count:r.interval==='year'?amount/(12*r.interval_count):r.interval==='week'?amount*52/(12*r.interval_count):r.interval==='day'?amount*365/(12*r.interval_count):null;
   if(monthly===null){unsupported++;continue;}totals.set(p.currency,(totals.get(p.currency)??0)+monthly);
  }
 }
 return {currencies:[...totals].map(([currency,mrr])=>({currency,mrr:Math.round(mrr),arr:Math.round(mrr*12)})),unsupported};
}

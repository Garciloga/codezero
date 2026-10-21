/**
 * Finance connector: converts a paid Stripe invoice of a company seat subscription
 * into one BI ledger row. Amounts stay in Stripe minor units (MXN cents); BI never
 * recalculates taxes, proration or refunds.
 */
export function seatInvoicePayment(invoice,order){
 if(!invoice||invoice.status!=='paid'||typeof invoice.id!=='string')return null;
 if(!order||typeof order.organization_id!=='string'||!order.organization_id)return null;
 const amount=invoice.amount_paid;
 if(!Number.isSafeInteger(amount)||amount<=0)return null;
 const currency=typeof invoice.currency==='string'?invoice.currency.toLowerCase():'';
 if(!/^[a-z]{3}$/.test(currency))return null;
 const paidAt=invoice.status_transitions?.paid_at;
 if(!Number.isSafeInteger(paidAt)||paidAt<=0)return null;
 return {
  stripe_invoice_id:invoice.id,
  organization_id:order.organization_id,
  amount_cents:amount,
  currency,
  paid_at:new Date(paidAt*1000).toISOString()
 };
}

export async function recordSeatInvoicePayment(admin,invoice,subscriptionId,customerId){
 if(invoice?.status!=='paid')return false;
 const {data:order,error}=await admin.from('company_seat_orders')
  .select('organization_id').eq('stripe_subscription_id',subscriptionId).eq('stripe_customer_id',customerId).maybeSingle();
 if(error)throw error;
 const row=seatInvoicePayment(invoice,order);
 if(!row)return false;
 // Webhook retries deliver the same invoice again: first write wins.
 const saved=await admin.from('bi_finance_payments').upsert(row,{onConflict:'stripe_invoice_id',ignoreDuplicates:true});
 if(saved.error)throw saved.error;
 return true;
}

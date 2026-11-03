import 'server-only';
import type Stripe from 'stripe';
import {testStripe} from './finance/stripe-adapter.ts';
import {liveBillingEnabled,liveStripe,liveTaxReady,assertMode} from './finance/live.ts';
import {employerStripeQAEnabled,assertStripeTaxMX} from './employer-billing';

export type Mode='test'|'live';
/** A disabled live flag never falls back to production's global Stripe key in QA. */
export function serviceBillingMode(env:NodeJS.ProcessEnv=process.env):Mode|null{
 if(employerStripeQAEnabled(env))return 'test';
 if(env.VERCEL_ENV==='production'&&env.TALENT_EMPLOYER_LIVE_ENABLED==='1'&&
  env.TALENT_EMPLOYER_SERVICE_SCHEMA_APPROVED==='1'&&
  env.TALENT_EMPLOYER_LEGAL_APPROVED==='1'&&env.TALENT_EMPLOYER_FINANCE_APPROVED==='1'&&
  /^whsec_[A-Za-z0-9]+$/.test(env.TALENT_EMPLOYER_SERVICE_WEBHOOK_LIVE_SECRET??'')&&
  liveBillingEnabled(env)&&/^(sk|rk)_live_[A-Za-z0-9]+$/.test(env.STRIPE_SECRET_KEY??''))return 'live';
 return null;
}
export function employerServiceStripe(mode:Mode):Stripe{
 if(serviceBillingMode()!==mode)throw Error('TALENT_BILLING_DISABLED');
 return mode==='test'?testStripe():liveStripe();
}
export async function requireEmployerTax(stripe:Stripe,mode:Mode){
 if(mode==='test')return assertStripeTaxMX(stripe);
 return liveTaxReady(stripe);
}
export type EmployerInvoiceArgs={
 milestoneId:string;requestId:string;organizationId:string;organizationName:string;
 description:string;netCents:number;currency:'MXN'|'USD';
 billingEmail:string;billingName:string;line1:string;postalCode:string;city:string;state:string
};
const root=(mode:Mode,id:string)=>'talent-b2b-'+mode+'-'+id;
const verify=(object:{livemode?:boolean},mode:Mode)=>assertMode(object,mode==='live');

export async function draftEmployerServiceInvoice(stripe:Stripe,mode:Mode,input:EmployerInvoiceArgs){
 await requireEmployerTax(stripe,mode);
 const key=root(mode,input.milestoneId);
 const customer=await stripe.customers.create({
  name:input.billingName,email:input.billingEmail,
  address:{country:'MX',line1:input.line1,postal_code:input.postalCode,city:input.city,state:input.state},
  metadata:{family:'talent_employer_service',request_id:input.requestId,organization_id:input.organizationId}
 },{idempotencyKey:key+':customer'});
 verify(customer,mode);
 const invoice=await stripe.invoices.create({
  customer:customer.id,currency:input.currency.toLowerCase(),
  collection_method:'send_invoice',days_until_due:10,auto_advance:false,
  pending_invoice_items_behavior:'exclude',automatic_tax:{enabled:true},
  metadata:{family:'talent_employer_service',milestone_id:input.milestoneId,
   request_id:input.requestId,organization_id:input.organizationId}
 },{idempotencyKey:key+':invoice'});
 verify(invoice,mode);
 if(invoice.status!=='draft'||invoice.customer!==customer.id||!invoice.automatic_tax.enabled)
  throw Error('TALENT_INVOICE_MISMATCH');
 await stripe.invoiceItems.create({
  customer:customer.id,invoice:invoice.id,amount:input.netCents,currency:input.currency.toLowerCase(),
  tax_behavior:'exclusive',description:'Garciloga Talent · '+input.description
 },{idempotencyKey:key+':line'});
 const checked=await stripe.invoices.retrieve(invoice.id);
 verify(checked,mode);
 if(checked.status!=='draft'||checked.subtotal!==input.netCents||
  checked.currency!==input.currency.toLowerCase()||checked.customer!==customer.id||
  !checked.automatic_tax.enabled)throw Error('TALENT_INVOICE_AMOUNT_MISMATCH');
 return {invoiceId:invoice.id,customerId:customer.id};
}
export async function finalizeEmployerServiceInvoice(stripe:Stripe,mode:Mode,args:{
 milestoneId:string;invoiceId:string;customerId:string;requestId:string;organizationId:string;
 netCents:number;currency:string
}){
 await requireEmployerTax(stripe,mode);
 const previous=await stripe.invoices.retrieve(args.invoiceId);
 verify(previous,mode);
 if(!['draft','open'].includes(String(previous.status))||
  previous.customer!==args.customerId||
  previous.metadata?.family!=='talent_employer_service'||
  previous.metadata?.milestone_id!==args.milestoneId||
  previous.metadata?.request_id!==args.requestId||
  previous.metadata?.organization_id!==args.organizationId||
  previous.subtotal!==args.netCents||previous.currency!==args.currency.toLowerCase()||
  !previous.automatic_tax.enabled)throw Error('TALENT_INVOICE_MISMATCH');
 const done=previous.status==='open'?previous:await stripe.invoices.finalizeInvoice(
  args.invoiceId,{auto_advance:false},{idempotencyKey:root(mode,args.milestoneId)+':finalize'});
 verify(done,mode);
 if(done.status!=='open'||!done.automatic_tax.enabled||done.automatic_tax.status!=='complete'||
  done.total_excluding_tax!==args.netCents||done.total<args.netCents||!done.hosted_invoice_url)
  throw Error('TALENT_TAX_INCOMPLETE');
 const link=new URL(done.hosted_invoice_url);
 if(link.protocol!=='https:'||link.hostname!=='invoice.stripe.com')throw Error('TALENT_STRIPE_URL_INVALID');
 return {taxCents:done.total-args.netCents,totalCents:done.total,hostedInvoiceUrl:done.hosted_invoice_url};
}
export async function sendEmployerServiceInvoice(stripe:Stripe,mode:Mode,args:{
 invoiceId:string;milestoneId:string;requestId:string;organizationId:string
}){
 const invoice=await stripe.invoices.retrieve(args.invoiceId);verify(invoice,mode);
 if(invoice.status!=='open'||invoice.metadata?.family!=='talent_employer_service'||
   invoice.metadata?.milestone_id!==args.milestoneId||invoice.metadata?.request_id!==args.requestId||
   invoice.metadata?.organization_id!==args.organizationId)throw Error('TALENT_INVOICE_UNAVAILABLE');
 const sent=await stripe.invoices.sendInvoice(args.invoiceId,{},{idempotencyKey:root(mode,args.milestoneId)+':send'});
 verify(sent,mode);
 if(sent.id!==args.invoiceId)throw Error('TALENT_INVOICE_UNAVAILABLE');
 return sent;
}

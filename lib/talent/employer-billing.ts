import 'server-only';
import type Stripe from 'stripe';
import {createHash} from 'node:crypto';
import {testStripe,assertTest} from './finance/stripe-adapter.ts';

export function employerStripeQAEnabled(env:NodeJS.ProcessEnv=process.env){
 const qaUrl=env.NEXT_PUBLIC_SUPABASE_URL??'';
 let host='';
 try{host=new URL(qaUrl).hostname;}catch{return false;}
 return (env.VERCEL_ENV==='preview'||(env.VERCEL_ENV===undefined&&env.NODE_ENV==='development'))
  &&host==='lfbviwinvgcydgcpfezp.supabase.co'
  &&['qa','sandbox'].includes(env.CODEZERO_ENVIRONMENT??'')
  &&env.CODEZERO_SANDBOX_PROJECT_REF==='lfbviwinvgcydgcpfezp'
  &&env.TALENT_ENABLED==='1'&&env.TALENT_EMPLOYER_STRIPE_QA_ENABLED==='1'
  &&/^(sk|rk)_test_[A-Za-z0-9]+$/.test(env.STRIPE_TEST_SECRET_KEY??'');
}
export function financeFingerprint(value:{requestId:string;netCents:number;currency:string;terms:string}){
 return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
export type TestInvoiceInput={requestId:string;organizationId:string;organizationName:string;position:string;email:string;
 country:'MX';postalCode:string;city:string;state:string;line1:string;netCents:number;currency:'MXN'|'USD'};
export async function employerStripeTest(){
 if(!employerStripeQAEnabled())throw Error('TALENT_STRIPE_QA_DISABLED');
 return testStripe();
}
export async function assertStripeTaxMX(stripe:Stripe){
 const [settings,registered]=await Promise.all([
  stripe.tax.settings.retrieve(),stripe.tax.registrations.list({status:'active',limit:100})
 ]);
 assertTest(settings);
 if(settings.status!=='active'||registered.has_more||
  !registered.data.some(r=>r.country==='MX'&&r.active_from<=Date.now()/1000&&(!r.expires_at||r.expires_at>Date.now()/1000)))
  throw Error('TALENT_STRIPE_TAX_NOT_READY');
}
export async function createDraftTestInvoice(stripe:Stripe,input:TestInvoiceInput){
 await assertStripeTaxMX(stripe);
 const prefix='talent-employer-qa-'+input.requestId;
 const customer=await stripe.customers.create({
  email:input.email,name:input.organizationName,
  address:{country:'MX',postal_code:input.postalCode,city:input.city,state:input.state,line1:input.line1},
  metadata:{family:'talent_employer_test',request_id:input.requestId,organization_id:input.organizationId}
 },{idempotencyKey:prefix+':customer'});
 assertTest(customer);
 const invoice=await stripe.invoices.create({
  customer:customer.id,currency:input.currency.toLowerCase(),
  collection_method:'send_invoice',days_until_due:10,auto_advance:false,
  pending_invoice_items_behavior:'exclude',automatic_tax:{enabled:true},
  metadata:{family:'talent_employer_test',request_id:input.requestId,organization_id:input.organizationId}
 },{idempotencyKey:prefix+':invoice'});
 assertTest(invoice);
 if(invoice.status!=='draft'||invoice.automatic_tax.enabled!==true||invoice.customer!==customer.id)
  throw Error('TALENT_STRIPE_DRAFT_MISMATCH');
 await stripe.invoiceItems.create({
  customer:customer.id,invoice:invoice.id,amount:input.netCents,
  currency:input.currency.toLowerCase(),tax_behavior:'exclusive',
  description:'Garciloga Talent - '+input.position+' - servicio de headhunting'
 },{idempotencyKey:prefix+':line'});
 const checked=await stripe.invoices.retrieve(invoice.id);
 assertTest(checked);
 if(checked.status!=='draft'||checked.currency!==input.currency.toLowerCase()||
   checked.subtotal!==input.netCents||checked.automatic_tax.enabled!==true)
  throw Error('TALENT_STRIPE_AMOUNT_REVIEW');
 return {invoiceId:checked.id,customerId:customer.id};
}
export async function finalizeDraftTestInvoice(stripe:Stripe,args:{invoiceId:string;customerId:string;requestId:string;organizationId:string;netCents:number;currency:string}){
 const previous=await stripe.invoices.retrieve(args.invoiceId);
 assertTest(previous);
 if(!['draft','open'].includes(String(previous.status))||previous.customer!==args.customerId||
    previous.metadata?.family!=='talent_employer_test'||
    previous.metadata?.request_id!==args.requestId||
    previous.metadata?.organization_id!==args.organizationId||
    previous.currency!==args.currency.toLowerCase()||
    previous.subtotal!==args.netCents||previous.automatic_tax.enabled!==true)
  throw Error('TALENT_STRIPE_INVOICE_MISMATCH');
 await assertStripeTaxMX(stripe);
 const finalized=previous.status==='open'?previous:await stripe.invoices.finalizeInvoice(args.invoiceId,{auto_advance:false},{idempotencyKey:'talent-employer-qa-'+args.requestId+':finalize'});
 assertTest(finalized);
 if(finalized.status!=='open'||finalized.automatic_tax.enabled!==true||
   finalized.automatic_tax.status!=='complete'||finalized.total_excluding_tax!==args.netCents||
   !finalized.hosted_invoice_url||finalized.total<args.netCents)
  throw Error('TALENT_STRIPE_TAX_CALCULATION_INCOMPLETE');
 return {invoiceId:finalized.id,hostedUrl:finalized.hosted_invoice_url,
  taxCents:finalized.total-args.netCents,totalCents:finalized.total};
}

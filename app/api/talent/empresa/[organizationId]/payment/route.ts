import {NextResponse} from 'next/server';
import {employerAccess} from '../../../../../../lib/talent/employer-requests';
import {employerServiceStripe,serviceBillingMode} from '../../../../../../lib/talent/employer-commercial-billing';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{organizationId:string}>};
const fail=(code:string,status=400)=>Response.json({code},{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request,{params}:Context){
 const mode=serviceBillingMode();
 if(!mode)return fail('TALENT_BILLING_DISABLED',404);
 const {organizationId}=await params,invoiceId=new URL(req.url).searchParams.get('invoiceId');
 if(!isUuid(invoiceId))return fail('TALENT_INVALID_INPUT');
 const ctx=await employerAccess(organizationId);
 if(!ctx)return fail('TALENT_FORBIDDEN',403);
 const invoice=await ctx.admin.from('talent_employer_service_invoices')
  .select('id,milestone_id,request_id,mode,invoice_id,customer_id,amount_cents,currency,total_cents,state')
  .eq('id',invoiceId).eq('mode',mode).in('state',['open','payment_failed','paid']).maybeSingle();
 if(invoice.error)return fail('TALENT_UNAVAILABLE',503);
 if(!invoice.data||!invoice.data.invoice_id)return fail('TALENT_INVOICE_NOT_FOUND',404);
 const record=invoice.data;
 const request=await ctx.admin.from('talent_employer_requests').select('id,organization_id')
  .eq('id',record.request_id).eq('organization_id',organizationId).maybeSingle();
 if(request.error)return fail('TALENT_UNAVAILABLE',503);
 if(!request.data)return fail('TALENT_FORBIDDEN',403);
 let stripeInvoice;
 try{stripeInvoice=await employerServiceStripe(mode).invoices.retrieve(record.invoice_id);}
 catch{return fail('TALENT_STRIPE_UNAVAILABLE',503);}
 if(stripeInvoice.livemode!==(mode==='live')||!['open','paid'].includes(String(stripeInvoice.status))||
  stripeInvoice.metadata?.family!=='talent_employer_service'||
  stripeInvoice.metadata?.milestone_id!==record.milestone_id||
  stripeInvoice.metadata?.request_id!==record.request_id||
  stripeInvoice.metadata?.organization_id!==organizationId||
  stripeInvoice.customer!==record.customer_id||
  stripeInvoice.currency!==record.currency.toLowerCase()||
  stripeInvoice.total!==record.total_cents||
  !stripeInvoice.automatic_tax.enabled||stripeInvoice.automatic_tax.status!=='complete'||
  !stripeInvoice.hosted_invoice_url)return fail('TALENT_INVOICE_VERIFICATION_REQUIRED',409);
 const target=new URL(stripeInvoice.hosted_invoice_url);
 if(target.protocol!=='https:'||target.hostname!=='invoice.stripe.com')
  return fail('TALENT_PAYMENT_URL_INVALID',503);
 const res=NextResponse.redirect(target,303);
 res.headers.set('Cache-Control','private, no-store');
 res.headers.set('Referrer-Policy','no-referrer');
 return res;
}

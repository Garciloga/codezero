import {NextResponse} from 'next/server';
import {employerAccess} from '../../../../../../lib/talent/employer-requests';
import {employerStripeQAEnabled,employerStripeTest} from '../../../../../../lib/talent/employer-billing';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{organizationId:string}>};
const fail=(code:string,status=400)=>Response.json({code},{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:Request,{params}:Context){
 if(!employerStripeQAEnabled())return fail('TALENT_STRIPE_QA_DISABLED',404);
 const {organizationId}=await params,id=new URL(req.url).searchParams.get('requestId');
 if(!isUuid(id))return fail('TALENT_INVALID_INPUT');
 const context=await employerAccess(organizationId);
 if(!context)return fail('TALENT_FORBIDDEN',403);
 const request=await context.admin.from('talent_employer_requests')
  .select('id,status').eq('id',id).eq('organization_id',organizationId).maybeSingle();
 if(request.error)return fail('TALENT_UNAVAILABLE',503);
 if(!request.data||!['approved','in_progress','shortlist_ready','completed'].includes(request.data.status))
  return fail('TALENT_NOT_FOUND',404);
 const row=await context.admin.from('talent_employer_test_invoices')
  .select('stripe_invoice_id,stripe_customer_id,state,total_cents,currency')
  .eq('request_id',id).eq('state','open').maybeSingle();
 if(row.error)return fail('TALENT_UNAVAILABLE',503);
 if(!row.data?.stripe_invoice_id||!row.data.stripe_customer_id)return fail('TALENT_PAYMENT_NOT_READY',404);
 let invoice;
 try{invoice=await(await employerStripeTest()).invoices.retrieve(row.data.stripe_invoice_id);}
 catch{return fail('TALENT_PAYMENT_UNAVAILABLE',503);}
 if(invoice.livemode||invoice.status!=='open'||invoice.metadata?.family!=='talent_employer_test'||
    invoice.metadata?.request_id!==id||invoice.metadata?.organization_id!==organizationId||
    invoice.customer!==row.data.stripe_customer_id||invoice.total!==row.data.total_cents||
    invoice.currency!==row.data.currency.toLowerCase()||invoice.automatic_tax.enabled!==true||
    invoice.automatic_tax.status!=='complete'||!invoice.hosted_invoice_url)
  return fail('TALENT_INVOICE_VERIFICATION_REQUIRED',409);
 const address=new URL(invoice.hosted_invoice_url);
 if(address.protocol!=='https:'||address.hostname!=='invoice.stripe.com')
  return fail('TALENT_PROVIDER_URL_INVALID',503);
 const response=NextResponse.redirect(address,303);
 response.headers.set('Cache-Control','private, no-store');
 response.headers.set('Referrer-Policy','no-referrer');
 return response;
}

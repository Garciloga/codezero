import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {employerStripeTest,employerStripeQAEnabled,financeFingerprint,createDraftTestInvoice,finalizeDraftTestInvoice} from '../../../../../../lib/talent/employer-billing';
export const runtime='nodejs';
const fail=(code:string,status=400)=>Response.json({code},{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
 if(!employerStripeQAEnabled())return fail('TALENT_STRIPE_QA_DISABLED',404);
 if(!isTrustedBrowserRequest(req))return fail('TALENT_FORBIDDEN',403);
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return fail('TALENT_FORBIDDEN',403);
 if(!(await consumeRateLimit('talent-b2b-stripe-qa-owner:'+staff.user.id,12,3600)).allowed)return fail('RATE_LIMITED',429);
 if(Number(req.headers.get('content-length')||0)>8000)return fail('TALENT_INVALID_INPUT',413);
 const form=await req.formData(),value=(key:string)=>String(form.get(key)??'').trim();
 const requestId=value('requestId'),action=value('action');
 if(!isUuid(requestId)||!['prepare','finalize'].includes(action))return fail('TALENT_INVALID_INPUT');
 const admin=createAdminSupabase();
 const request=await admin.from('talent_employer_requests')
   .select('id,organization_id,requested_by,position_title,status,quoted_fee_cents,quoted_currency,quote_terms')
   .eq('id',requestId).maybeSingle();
 if(request.error)return fail('TALENT_UNAVAILABLE',503);
 if(!request.data||!['approved','in_progress','shortlist_ready','completed'].includes(request.data.status))
  return fail('TALENT_QUOTE_NOT_ACCEPTED',409);
 const accepted=request.data;
 const net=Number(accepted.quoted_fee_cents);
 if(!Number.isSafeInteger(net)||net<1||net>99999999||
   !['MXN','USD'].includes(String(accepted.quoted_currency))||!accepted.quote_terms)
  return fail('TALENT_QUOTE_INVALID',409);
 const currency=accepted.quoted_currency as 'MXN'|'USD';
 const fingerprint=financeFingerprint({requestId,netCents:net,currency,terms:accepted.quote_terms});
 const existing=await admin.from('talent_employer_test_invoices').select('*').eq('request_id',requestId).maybeSingle();
 if(existing.error)return fail('TALENT_UNAVAILABLE',503);
 const back=(result:string)=>{
  const target=new URL('/admin/crm/talent',req.url);target.searchParams.set('result',result);target.searchParams.set('case',requestId);
  return NextResponse.redirect(target,303);
 };
 if(action==='prepare'){
  if(existing.data)return fail('TALENT_INVOICE_ALREADY_PREPARED',409);
  const email=value('billingEmail').toLowerCase(),postalCode=value('billingPostalCode');
  const city=value('billingCity'),state=value('billingState'),line1=value('billingLine1');
  if(!/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/.test(email)||!/^[0-9]{5}$/.test(postalCode)||
   city.length<2||city.length>90||state.length<2||state.length>90||line1.length<5||line1.length>160)
   return fail('TALENT_BILLING_ADDRESS_REQUIRED');
  const company=await admin.from('organizations').select('name,active')
    .eq('id',accepted.organization_id).maybeSingle();
  if(company.error)return fail('TALENT_UNAVAILABLE',503);
  if(!company.data?.active)return fail('TALENT_INVALID_ORGANIZATION',409);
  const reserved=await admin.from('talent_employer_test_invoices').insert({
   request_id:requestId,issued_by:staff.user.id,quote_fingerprint:fingerprint,
   quoted_fee_cents:net,currency,state:'preparing'
  }).select('request_id').single();
  if(reserved.error)return fail(reserved.error.code==='23505'?'TALENT_INVOICE_ALREADY_PREPARED':'TALENT_UNAVAILABLE',reserved.error.code==='23505'?409:503);
  let provider;
  try{
   const stripe=await employerStripeTest();
   provider=await createDraftTestInvoice(stripe,{
    requestId,organizationId:accepted.organization_id,organizationName:company.data.name,
    position:accepted.position_title,email,postalCode,city,state,line1,country:'MX',netCents:net,currency
   });
  }catch{return fail('TALENT_STRIPE_TAX_QA_UNAVAILABLE',503);}
  const saved=await admin.from('talent_employer_test_invoices').update({
   stripe_customer_id:provider.customerId,stripe_invoice_id:provider.invoiceId,
   state:'draft',updated_at:new Date().toISOString()
  }).eq('request_id',requestId).eq('state','preparing').eq('quote_fingerprint',fingerprint).select('request_id').maybeSingle();
  if(saved.error||!saved.data)return fail('TALENT_BILLING_RECONCILIATION_REQUIRED',503);
  return back('billing_draft');
 }
 const billing=existing.data;
 if(!billing||billing.state!=='draft'||!billing.stripe_invoice_id||!billing.stripe_customer_id||
    billing.quote_fingerprint!==fingerprint)return fail('TALENT_BILLING_DRAFT_REQUIRED',409);
 let invoice;
 try{
  const stripe=await employerStripeTest();
  invoice=await finalizeDraftTestInvoice(stripe,{
   invoiceId:billing.stripe_invoice_id,customerId:billing.stripe_customer_id,
   requestId,organizationId:accepted.organization_id,netCents:net,currency
  });
 }catch{return fail('TALENT_STRIPE_TAX_QA_UNAVAILABLE',503);}
 const saved=await admin.from('talent_employer_test_invoices').update({
  state:'open',tax_cents:invoice.taxCents,total_cents:invoice.totalCents,updated_at:new Date().toISOString()
 }).eq('request_id',requestId).eq('state','draft').eq('stripe_invoice_id',invoice.invoiceId).select('request_id').maybeSingle();
 if(saved.error||!saved.data)return fail('TALENT_BILLING_RECONCILIATION_REQUIRED',503);
 return back('billing_open');
}

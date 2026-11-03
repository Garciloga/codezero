import {NextResponse} from 'next/server';
import {randomUUID,createHash} from 'node:crypto';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {serviceBillingMode,employerServiceStripe,requireEmployerTax,
 draftEmployerServiceInvoice,finalizeEmployerServiceInvoice,sendEmployerServiceInvoice} from '../../../../../../lib/talent/employer-commercial-billing';
export const runtime='nodejs';
const err=(code:string,status=400)=>Response.json({code},{status,headers:{'Cache-Control':'no-store'}});
const validMoney=(s:string)=>/^\d{1,9}(?:\.\d{1,2})?$/.test(s)&&Number(s)>0;
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return err('TALENT_FORBIDDEN',403);
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return err('TALENT_FORBIDDEN',403);
 if(!(await consumeRateLimit('talent-b2b-commercial-owner:'+staff.user.id,35,3600)).allowed)return err('RATE_LIMITED',429);
 let f:FormData;try{f=await boundedForm(req,12000);}catch{return err('TALENT_INVALID_INPUT',413);}
 const val=(key:string)=>String(f.get(key)??'').trim();
 const requestId=val('requestId'),action=val('action');
 if(!isUuid(requestId)||!['plan','approve','prepare','finalize','send','void','reconcile'].includes(action))
  return err('TALENT_INVALID_INPUT');
 const admin=createAdminSupabase();
 const request=await admin.from('talent_employer_requests')
  .select('id,organization_id,position_title,status,quoted_fee_cents,quoted_currency,quoted_fee_model')
  .eq('id',requestId).maybeSingle();
 if(request.error)return err('TALENT_UNAVAILABLE',503);
 if(!request.data||!['approved','in_progress','shortlist_ready','completed'].includes(request.data.status))
  return err('TALENT_QUOTE_NOT_ACCEPTED',409);
 const row=request.data;
 if(!['plan','approve'].includes(action)){
  const agreement=await admin.from('talent_employer_service_agreements')
   .select('status,version,fee_cents,currency,fee_model').eq('request_id',requestId)
   .order('version',{ascending:false}).limit(1);
  if(agreement.error)return err('TALENT_AGREEMENT_UNAVAILABLE',503);
  const signed=agreement.data?.[0];
  if(signed?.status!=='accepted')return err('TALENT_AGREEMENT_ACCEPTANCE_REQUIRED',409);
  if(Number(signed.fee_cents)!==Number(row.quoted_fee_cents)||signed.currency!==row.quoted_currency||
     signed.fee_model!==row.quoted_fee_model)return err('TALENT_AGREEMENT_QUOTE_CHANGED',409);
 }
 const back=(result:string)=>{
  const url=new URL('/admin/crm/talent/operaciones',req.url);
  url.searchParams.set('case',requestId);url.searchParams.set('result',result);
  return NextResponse.redirect(url,303);
 };
 if(action==='plan'){
  const amount=val('amount'),kind=val('kind'),dueWhen=val('dueWhen'),description=val('description');
  if(!validMoney(amount)||description.length<8||description.length>350||
    !['fixed','retainer','success','interim'].includes(kind)||
    !['accepted','search_started','hire_confirmed','manual'].includes(dueWhen))
   return err('TALENT_INVALID_INPUT');
  const fee=await admin.rpc('talent_employer_plan_fee',{
   p_request:requestId,p_key:isUuid(val('milestoneKey'))?val('milestoneKey'):randomUUID(),
   p_actor:staff.user.id,p_kind:kind,p_when:dueWhen,p_description:description,
   p_amount:Math.round(Number(amount)*100)
  });
  if(fee.error)return err(/CAP_EXCEEDED/.test(fee.error.message)?'TALENT_QUOTE_CAP_EXCEEDED':'TALENT_MILESTONE_INVALID',409);
  return back('fee_planned');
 }
 const milestoneId=val('milestoneId');
 if(!isUuid(milestoneId))return err('TALENT_INVALID_INPUT');
 const milestone=await admin.from('talent_employer_fee_milestones')
  .select('id,kind,due_when,description,amount_cents,currency,status')
  .eq('id',milestoneId).eq('request_id',requestId).maybeSingle();
 if(milestone.error||!milestone.data)return err('TALENT_MILESTONE_NOT_FOUND',404);
 const milestoneRow=milestone.data;
 if(action==='approve'){
  if(milestoneRow.status!=='planned')return err('TALENT_INVALID_TRANSITION',409);
  if(milestoneRow.due_when==='search_started'&&!['in_progress','shortlist_ready','completed'].includes(row.status))
   return err('TALENT_MILESTONE_NOT_DUE',409);
  if(milestoneRow.due_when==='hire_confirmed'){
   const hires=await admin.from('talent_employer_hires').select('id').eq('request_id',requestId).limit(1);
   if(hires.error)return err('TALENT_UNAVAILABLE',503);
   if(!hires.data?.length)return err('TALENT_MILESTONE_NOT_DUE',409);
  }
  const approved=await admin.from('talent_employer_fee_milestones')
   .update({status:'approved',approved_at:new Date().toISOString(),approved_by:staff.user.id,updated_at:new Date().toISOString()})
   .eq('id',milestoneId).eq('request_id',requestId).eq('status','planned').select('id').maybeSingle();
  if(approved.error||!approved.data)return err('TALENT_INVALID_TRANSITION',409);
  return back('fee_approved');
 }
 const mode=serviceBillingMode();
 if(!mode)return err('TALENT_BILLING_DISABLED',404);
 const stripe=employerServiceStripe(mode);
 const existing=await admin.from('talent_employer_service_invoices')
  .select('id,milestone_id,request_id,mode,state,invoice_id,customer_id,amount_cents,currency,tax_cents,total_cents,refunded_cents,sent_at')
  .eq('milestone_id',milestoneId).eq('request_id',requestId).maybeSingle();
 if(existing.error)return err('TALENT_UNAVAILABLE',503);
 if(existing.data&&existing.data.mode!==mode)return err('TALENT_INVOICE_MODE_MISMATCH',409);
 if(action==='prepare'){
  if(milestoneRow.status!=='approved'||existing.data&&existing.data.state!=='preparing')
   return err('TALENT_MILESTONE_NOT_READY',409);
  const email=val('billingEmail').toLowerCase(),name=val('billingName'),
   line1=val('billingLine1'),postalCode=val('billingPostalCode'),city=val('billingCity'),state=val('billingState');
  if(!/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/.test(email)||name.length<3||name.length>150||
    !/^[0-9]{5}$/.test(postalCode)||line1.length<5||line1.length>160||
    city.length<2||city.length>90||state.length<2||state.length>90)
   return err('TALENT_BILLING_ADDRESS_REQUIRED');
  const company=await admin.from('organizations').select('id,name,active').eq('id',row.organization_id).maybeSingle();
  if(company.error||!company.data?.active)return err('TALENT_ORGANIZATION_INVALID',409);
  try{await requireEmployerTax(stripe,mode);}catch{return err('TALENT_STRIPE_TAX_NOT_CONFIGURED',503);}
  let invoiceRow=existing.data;
  if(!invoiceRow){
   const reserved=await admin.from('talent_employer_service_invoices').insert({
    milestone_id:milestoneId,request_id:requestId,mode,state:'preparing',
    amount_cents:milestoneRow.amount_cents,currency:milestoneRow.currency,owner_id:staff.user.id
   }).select('id,milestone_id,request_id,mode,state,invoice_id,customer_id,amount_cents,currency,tax_cents,total_cents,refunded_cents,sent_at').single();
   if(reserved.error)return err(reserved.error.code==='23505'?'TALENT_INVOICE_ALREADY_PREPARED':'TALENT_UNAVAILABLE',reserved.error.code==='23505'?409:503);
   invoiceRow=reserved.data;
  }
  try{
   const result=await draftEmployerServiceInvoice(stripe,mode,{
    milestoneId,requestId,organizationId:row.organization_id,organizationName:company.data.name,
    description:milestoneRow.description,netCents:Number(milestoneRow.amount_cents),currency:milestoneRow.currency as 'MXN'|'USD',
    billingEmail:email,billingName:name,line1,postalCode,city,state
   });
   const saved=await admin.from('talent_employer_service_invoices').update({
    invoice_id:result.invoiceId,customer_id:result.customerId,state:'draft',updated_at:new Date().toISOString()
   }).eq('id',invoiceRow.id).eq('state','preparing').select('id').maybeSingle();
   if(saved.error||!saved.data)return err('TALENT_BILLING_RECONCILIATION_REQUIRED',503);
   return back('invoice_draft');
  }catch{return err('TALENT_STRIPE_PREPARATION_FAILED',503);}
 }
 if(!existing.data||!existing.data.invoice_id||!existing.data.customer_id||
    existing.data.amount_cents!==milestoneRow.amount_cents||
    existing.data.currency!==milestoneRow.currency)return err('TALENT_INVOICE_NOT_READY',409);
 const bill=existing.data;
 try{
  if(action==='reconcile'){
   if(!['open','payment_failed','paid','disputed','uncollectible'].includes(bill.state))
    return err('TALENT_RECONCILE_NOT_READY',409);
   if(bill.state==='disputed')return err('TALENT_DISPUTE_REQUIRES_REVIEW',409);
   const current=await stripe.invoices.retrieve(bill.invoice_id);
   if(current.livemode!==(mode==='live')||
     current.metadata?.family!=='talent_employer_service'||
     current.metadata?.milestone_id!==milestoneId||
     current.metadata?.request_id!==requestId||
     current.metadata?.organization_id!==row.organization_id||
     current.customer!==bill.customer_id||
     current.currency!==bill.currency.toLowerCase()||
     !current.automatic_tax.enabled||current.automatic_tax.status!=='complete'||
     current.total_excluding_tax==null||current.total_excluding_tax!==Number(bill.amount_cents)||
     current.total!==Number(bill.total_cents)||
     current.total-current.total_excluding_tax!==Number(bill.tax_cents))
    return err('TALENT_INVOICE_MISMATCH',409);
   const state=current.status==='paid'?'paid':current.status==='void'?'void':
    current.status==='uncollectible'?'uncollectible':null;
   if(!state)return err('TALENT_RECONCILE_NO_CONFIRMED_CHANGE',409);
   if(state==='paid'&&current.amount_paid!==current.total)return err('TALENT_PAYMENT_NOT_SETTLED',409);
   const type=state==='paid'?'invoice.paid':state==='void'?'invoice.voided':'invoice.marked_uncollectible';
   const fingerprint=createHash('sha256').update(JSON.stringify({
    mode,invoiceId:current.id,status:state,total:current.total,paid:current.amount_paid
   })).digest('hex');
   const reconciled=await admin.rpc('talent_employer_apply_invoice_event',{
    p_invoice:bill.id,p_provider_event:'owner-reconcile-'+fingerprint,
    p_type:type,p_state:state,p_refunded:Number(bill.refunded_cents??0)
   });
   if(reconciled.error)return err('TALENT_RECONCILIATION_FAILED',503);
   return back(reconciled.data?'invoice_reconciled':'invoice_already_reconciled');
  }
  if(action==='finalize'){
   if(bill.state!=='draft'||milestoneRow.status!=='approved')return err('TALENT_INVALID_TRANSITION',409);
   const result=await finalizeEmployerServiceInvoice(stripe,mode,{
    milestoneId,invoiceId:bill.invoice_id,customerId:bill.customer_id,requestId,
    organizationId:row.organization_id,netCents:Number(milestoneRow.amount_cents),currency:milestoneRow.currency
   });
   const done=await admin.rpc('talent_employer_mark_invoice_open',{
    p_invoice:bill.id,p_tax:result.taxCents,p_total:result.totalCents,p_url:result.hostedInvoiceUrl
   });
   if(done.error)return err('TALENT_BILLING_RECONCILIATION_REQUIRED',503);
   return back('invoice_open');
  }
  if(action==='send'){
   if(!['open','payment_failed'].includes(bill.state)||bill.sent_at)return err('TALENT_INVALID_TRANSITION',409);
   await sendEmployerServiceInvoice(stripe,mode,{
    invoiceId:bill.invoice_id,milestoneId,requestId,organizationId:row.organization_id
   });
   const saved=await admin.from('talent_employer_service_invoices')
    .update({sent_at:new Date().toISOString(),updated_at:new Date().toISOString()})
    .eq('id',bill.id).is('sent_at',null).select('id').maybeSingle();
   if(saved.error||!saved.data)return err('TALENT_BILLING_RECONCILIATION_REQUIRED',503);
   return back('invoice_sent');
  }
  if(action==='void'){
   if(!['open','payment_failed'].includes(bill.state))return err('TALENT_INVALID_TRANSITION',409);
   const invoice=await stripe.invoices.retrieve(bill.invoice_id);
   if(invoice.livemode!==(mode==='live')||invoice.metadata?.milestone_id!==milestoneId||
      invoice.metadata?.request_id!==requestId||invoice.status!=='open')
    return err('TALENT_INVOICE_MISMATCH',409);
   const voided=await stripe.invoices.voidInvoice(bill.invoice_id);
   if(voided.status!=='void')return err('TALENT_INVOICE_MISMATCH',409);
   const saved=await admin.rpc('talent_employer_mark_invoice_void',{p_invoice:bill.id});
   if(saved.error)return err('TALENT_BILLING_RECONCILIATION_REQUIRED',503);
   return back('invoice_voided');
  }
 }catch{return err('TALENT_STRIPE_UNAVAILABLE',503);}
 return err('TALENT_INVALID_INPUT');
}

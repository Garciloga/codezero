import 'server-only';
import {createAdminSupabase} from '../admin';
import {employerServiceStripe,serviceBillingMode,type Mode} from './employer-commercial-billing';
export async function reconcileEmployerInvoiceWebhook(req:Request,mode:Mode){
 if(serviceBillingMode()!==mode)return new Response('Disabled',{status:404});
 const secret=mode==='live'?process.env.TALENT_EMPLOYER_SERVICE_WEBHOOK_LIVE_SECRET:
  process.env.TALENT_EMPLOYER_SERVICE_WEBHOOK_TEST_SECRET;
 if(!secret?.startsWith('whsec_'))return new Response('Webhook is not configured',{status:503});
 const signature=req.headers.get('stripe-signature');
 if(!signature)return new Response('Signature required',{status:400});
 const content=await req.text();if(content.length>200000)return new Response('Payload too large',{status:413});
 const stripe=employerServiceStripe(mode);
 let event;
 try{event=stripe.webhooks.constructEvent(content,signature,secret);}
 catch{return new Response('Signature invalid',{status:400});}
 if(event.livemode!==(mode==='live'))return new Response('Mode mismatch',{status:400});
 const relevant=new Set(['invoice.paid','invoice.payment_failed','invoice.voided','invoice.marked_uncollectible','invoice.finalized','charge.refunded','charge.dispute.created']);
 if(!relevant.has(event.type))return Response.json({received:true,ignored:true});
 let invoiceId:string|null=null,refundedCents=0;
 if(event.type.startsWith('invoice.')){
  invoiceId=(event.data.object as {id?:string}).id??null;
 }else{
  const charge=event.data.object as unknown as {id?:string;charge?:string|{id:string};invoice?:string|{id:string};amount_refunded?:number};
  // A dispute event is a dispute (dp_), not a charge (ch_). Never retrieve dp_ as a charge.
  const chargeId=event.type==='charge.dispute.created'
   ?(typeof charge.charge==='string'?charge.charge:charge.charge?.id)
   :charge.id;
  if(!chargeId||!/^ch_[A-Za-z0-9]+$/.test(chargeId))return Response.json({received:true,ignored:true});
  let fetched;try{fetched=await stripe.charges.retrieve(chargeId);}catch{return new Response('Charge unavailable',{status:503});}
  if(fetched.livemode!==(mode==='live'))return new Response('Charge mode mismatch',{status:400});
  const rawInvoice=(fetched as unknown as {invoice?:string|{id:string}}).invoice;
  invoiceId=typeof rawInvoice==='string'?rawInvoice:rawInvoice?.id??null;
  refundedCents=fetched.amount_refunded??0;
  if(!invoiceId)return Response.json({received:true,ignored:true});
 }
 if(!invoiceId||!/^in_[A-Za-z0-9]+$/.test(invoiceId))return new Response('Invalid invoice id',{status:400});
 let invoice;
 try{invoice=await stripe.invoices.retrieve(invoiceId);}
 catch{return new Response('Stripe invoice unavailable',{status:503});}
 if(invoice.livemode!==(mode==='live'))return new Response('Invoice mode mismatch',{status:400});
 if(invoice.metadata?.family!=='talent_employer_service')return Response.json({received:true,ignored:true});
 const milestoneId=invoice.metadata.milestone_id,requestId=invoice.metadata.request_id,organizationId=invoice.metadata.organization_id;
 if(!milestoneId||!requestId||!organizationId)return new Response('Invoice metadata incomplete',{status:409});
 const db=createAdminSupabase();
 const [saved,request,milestone]=await Promise.all([
  db.from('talent_employer_service_invoices').select('id,milestone_id,request_id,mode,invoice_id,customer_id,amount_cents,currency,tax_cents,total_cents,state')
   .eq('invoice_id',invoiceId).eq('mode',mode).maybeSingle(),
  db.from('talent_employer_requests').select('organization_id').eq('id',requestId).maybeSingle(),
  db.from('talent_employer_fee_milestones').select('request_id').eq('id',milestoneId).maybeSingle()
 ]);
 if(saved.error||request.error||milestone.error)return new Response('Database lookup unavailable',{status:503});
 const row=saved.data;
 if(!row||row.milestone_id!==milestoneId||row.request_id!==requestId||
  request.data?.organization_id!==organizationId||milestone.data?.request_id!==requestId||
  invoice.customer!==row.customer_id||invoice.currency!==row.currency.toLowerCase()||
  !invoice.automatic_tax.enabled||invoice.automatic_tax.status!=='complete'||
  invoice.total_excluding_tax==null||invoice.total_excluding_tax!==row.amount_cents||
  invoice.total!==row.total_cents||invoice.total-invoice.total_excluding_tax!==row.tax_cents)
  return new Response('Invoice identity and amount mismatch',{status:409});
 const state=event.type==='charge.dispute.created'?'disputed':
  invoice.status==='paid'?'paid':invoice.status==='void'?'void':
  invoice.status==='uncollectible'?'uncollectible':
  event.type==='invoice.payment_failed'?'payment_failed':'open';
 if(!['disputed','paid','void','uncollectible','payment_failed','open'].includes(state))
  return new Response('Invalid invoice state',{status:409});
 const rpc=await db.rpc('talent_employer_apply_invoice_event',{
  p_invoice:row.id,p_provider_event:event.id,p_type:event.type,p_state:state,p_refunded:refundedCents
 });
 if(rpc.error)return new Response('Cannot reconcile invoice state',{status:503,headers:{'Retry-After':'30'}});
 return Response.json({received:true,applied:rpc.data===true});
}

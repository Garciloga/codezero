import {createAdminSupabase} from '../../../../../../lib/admin';
import {employerStripeQAEnabled,employerStripeTest} from '../../../../../../lib/talent/employer-billing';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const relevant=new Set(['invoice.paid','invoice.payment_failed','invoice.voided','invoice.marked_uncollectible','invoice.finalized']);
export async function POST(req:Request){
 if(!employerStripeQAEnabled())return new Response('Not found',{status:404});
 const secret=process.env.TALENT_EMPLOYER_STRIPE_QA_WEBHOOK_SECRET;
 if(!secret||!secret.startsWith('whsec_'))return new Response('Webhook disabled',{status:503});
 const signature=req.headers.get('stripe-signature');
 if(!signature)return new Response('Signature required',{status:400});
 const body=await req.text();
 if(body.length>100000)return new Response('Payload too large',{status:413});
 const stripe=await employerStripeTest();
 let event;
 try{event=stripe.webhooks.constructEvent(body,signature,secret);}
 catch{return new Response('Invalid signature',{status:400});}
 if(event.livemode!==false)return new Response('Live event rejected',{status:400});
 if(!relevant.has(event.type))return Response.json({received:true,ignored:true});
 const raw=event.data.object as {id?:string};
 if(!raw.id||!/^in_[A-Za-z0-9]+$/.test(raw.id))return new Response('Invalid invoice',{status:400});
 let invoice;
 try{invoice=await stripe.invoices.retrieve(raw.id);}
 catch{return new Response('Invoice fetch unavailable',{status:503});}
 const requestId=invoice.metadata?.request_id;
 const organizationId=invoice.metadata?.organization_id;
 if(invoice.livemode!==false||invoice.metadata?.family!=='talent_employer_test'||
  !requestId||!organizationId)return Response.json({received:true,ignored:true});
 const admin=createAdminSupabase();
 const joined=await admin.from('talent_employer_test_invoices')
  .select('request_id,stripe_customer_id,stripe_invoice_id,total_cents,tax_cents,currency,quoted_fee_cents')
  .eq('request_id',requestId).eq('stripe_invoice_id',invoice.id).maybeSingle();
 if(joined.error)return new Response('Invoice lookup unavailable',{status:503});
 if(!joined.data)return new Response('Invoice not linked to employer case',{status:409});
 const request=await admin.from('talent_employer_requests')
  .select('organization_id').eq('id',requestId).eq('organization_id',organizationId).maybeSingle();
 if(request.error)return new Response('Owner lookup unavailable',{status:503});
 if(!request.data)return new Response('Organization mismatch',{status:409});
 const billing=joined.data;
 if(invoice.customer!==billing.stripe_customer_id||
   invoice.currency!==billing.currency.toLowerCase()||
   invoice.automatic_tax.enabled!==true||invoice.automatic_tax.status!=='complete'||
   invoice.total_excluding_tax==null||invoice.total_excluding_tax!==billing.quoted_fee_cents||
   invoice.total!==billing.total_cents||
   invoice.total-invoice.total_excluding_tax!==billing.tax_cents)
  return new Response('Provider invoice mismatch',{status:409});
 const state=invoice.status==='paid'?'paid':
  invoice.status==='void'?'void':invoice.status==='uncollectible'?'uncollectible':
  event.type==='invoice.payment_failed'?'payment_failed':'open';
 if(!['paid','void','uncollectible','open','payment_failed'].includes(state))
  return new Response('Invalid state',{status:409});
 const applied=await admin.rpc('talent_employer_apply_test_invoice_event',{
  p_request:requestId,p_invoice:invoice.id,p_event:event.id,p_state:state,
  p_tax:billing.tax_cents,p_total:billing.total_cents
 });
 if(applied.error)return new Response('Billing state conflict',{status:503,headers:{'Retry-After':'30'}});
 return Response.json({received:true,updated:applied.data===true});
}

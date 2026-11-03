import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {checkoutDocument,creditNoteDocument,invoiceDocument,refundDocument,referencedRateIds,snapshotDiff,type TaxDocument} from './stripe-tax-ledger';

type Admin=ReturnType<typeof createAdminSupabase>;
type O=Record<string,unknown>;
/** Webhook events that create or change a fiscal document. All are read-only on Stripe. */
export const TAX_EVENTS=new Set(['invoice.finalized','invoice.paid','invoice.payment_failed','invoice.voided','invoice.marked_uncollectible','invoice.updated',
 'credit_note.created','credit_note.updated','credit_note.voided','checkout.session.completed','checkout.session.async_payment_succeeded',
 'charge.refunded','refund.created','refund.updated']);

async function rateMap(stripe:Stripe,raw:unknown,cache:Map<string,O>){
 for(const id of referencedRateIds(raw))if(!cache.has(id)){
  // Read-only lookup of the jurisdiction Stripe applied (country, state, type, percentage).
  try{cache.set(id,await stripe.taxRates.retrieve(id) as unknown as O);}catch{/* kept without jurisdiction details */}
 }
 return cache;
}
async function links(admin:Admin,doc:TaxDocument){
 let organization_id:string|null=null,profile_id:string|null=null;
 if(doc.subscription_id){const r=await admin.from('company_seat_orders').select('organization_id').eq('stripe_subscription_id',doc.subscription_id).maybeSingle();if(r.error)throw Error('TAX_LINK_UNAVAILABLE');organization_id=r.data?.organization_id??null;}
 if(!organization_id&&doc.invoice_id&&doc.kind!=='invoice'){const r=await admin.from('finance_stripe_tax_documents').select('organization_id,profile_id').eq('stripe_id',doc.invoice_id).maybeSingle();if(r.error)throw Error('TAX_LINK_UNAVAILABLE');organization_id=r.data?.organization_id??null;profile_id=r.data?.profile_id??null;}
 if(!profile_id&&doc.customer_id){const r=await admin.from('profiles').select('id').eq('stripe_customer_id',doc.customer_id).limit(1).maybeSingle();if(r.error)throw Error('TAX_LINK_UNAVAILABLE');profile_id=r.data?.id??null;}
 return {organization_id,profile_id};
}
export async function saveTaxDocument(admin:Admin,doc:TaxDocument,eventId:string|null){
 const l=await links(admin,doc);
 const r=await admin.rpc('finance_stripe_tax_upsert_v1',{p_doc:{...doc,...l,last_event_id:eventId,fetched_at:new Date().toISOString()}});
 if(r.error)throw Error('TAX_DOCUMENT_SAVE_FAILED');return r.data as string;
}
async function saveCreditNote(stripe:Stripe,admin:Admin,cn:O,eventId:string|null,cache:Map<string,O>){
 const doc=creditNoteDocument(cn,await rateMap(stripe,cn,cache));if(!doc)return null;
 await saveTaxDocument(admin,doc,eventId);
 // Refunds settled by this credit note carry their tax split in the credit note itself.
 for(const id of doc.refund_ids){const refund=await stripe.refunds.retrieve(id);const r=refundDocument(refund,true);if(r){r.customer_id=doc.customer_id;r.invoice_id=doc.invoice_id;await saveTaxDocument(admin,r,eventId);}}
 return doc;
}
async function refundCovered(admin:Admin,id:string){
 const r=await admin.from('finance_stripe_tax_documents').select('stripe_id').eq('kind','credit_note').contains('refund_ids',[id]).limit(1);
 if(r.error)throw Error('TAX_LINK_UNAVAILABLE');return (r.data??[]).length>0;
}

/**
 * Records the fiscal snapshot for a signed webhook event. Every object is re-read from
 * Stripe so the stored amounts are Stripe's current values, not the event payload.
 * Retried events re-upsert the same row (no duplicates); the event lease already
 * prevents concurrent processing of one event id.
 */
export async function recordStripeTaxEvent(stripe:Stripe,admin:Admin,event:Stripe.Event){
 if(!TAX_EVENTS.has(event.type))return null;
 const cache=new Map<string,O>(),obj=event.data.object as unknown as O;
 if(event.type.startsWith('invoice.')){
  const invoice=await stripe.invoices.retrieve(String(obj.id));
  const doc=invoiceDocument(invoice,await rateMap(stripe,invoice,cache));if(!doc)return null;// Not a complete Stripe fiscal document: nothing is recorded or estimated.
  if(doc.status==='draft')return null;// Drafts change freely; finalized invoices are the fiscal record.
  await saveTaxDocument(admin,doc,event.id);return doc;
 }
 if(event.type.startsWith('credit_note.'))return saveCreditNote(stripe,admin,await stripe.creditNotes.retrieve(String(obj.id)) as unknown as O,event.id,cache);
 if(event.type.startsWith('checkout.session.')){
  if(obj.mode!=='payment'||obj.invoice)return null;
  const session=await stripe.checkout.sessions.retrieve(String(obj.id),{expand:['total_details.breakdown']});
  const doc=checkoutDocument(session);if(!doc)return null;await saveTaxDocument(admin,doc,event.id);return doc;
 }
 const refunds=event.type==='charge.refunded'?(await stripe.refunds.list({charge:String(obj.id),limit:100})).data:[await stripe.refunds.retrieve(String(obj.id))];
 let last:TaxDocument|null=null;
 for(const refund of refunds){const doc=refundDocument(refund,await refundCovered(admin,refund.id));if(doc){await saveTaxDocument(admin,doc,event.id);last=doc;}}
 return last;
}

const MAX_DOCS=2000;
/**
 * Reconciliation: re-reads every invoice and credit note Stripe holds for the window and
 * replaces any stored snapshot that differs. Read-only on Stripe; never charges or refunds.
 */
export async function syncStripeTaxDocuments(start:Date,end:Date,client?:Stripe,admin=createAdminSupabase()){
 const key=process.env.STRIPE_SECRET_KEY;if(!client&&!key)return {state:'not_configured' as const,documents:0,corrected:[] as string[],missing:[] as string[]};
 const stripe=client??new Stripe(key!),created={gte:Math.floor(start.getTime()/1000),lt:Math.floor(end.getTime()/1000)},cache=new Map<string,O>();
 const corrected:string[]=[],missing:string[]=[];let documents=0,partial=false;
 const compare=async(doc:TaxDocument)=>{
  const r=await admin.from('finance_stripe_tax_documents').select('status,subtotal,discount,tax,tax_inclusive,tax_exclusive,total,amount_paid,currency').eq('stripe_id',doc.stripe_id).maybeSingle();
  if(r.error)throw Error('TAX_RECONCILE_UNAVAILABLE');
  const diff=snapshotDiff(r.data as Partial<TaxDocument>|null,doc);
  if(diff[0]==='missing')missing.push(doc.stripe_id);else if(diff.length)corrected.push(doc.stripe_id);
  if(diff.length)await saveTaxDocument(admin,doc,null);documents++;
 };
 for await(const invoice of stripe.invoices.list({created,limit:100})){
  if(documents>=MAX_DOCS){partial=true;break;}
  if(invoice.status==='draft')continue;
  const doc=invoiceDocument(invoice,await rateMap(stripe,invoice,cache));if(doc)await compare(doc);
 }
 for await(const cn of stripe.creditNotes.list({created,limit:100} as Stripe.CreditNoteListParams)){
  if(documents>=MAX_DOCS){partial=true;break;}
  const doc=creditNoteDocument(cn,await rateMap(stripe,cn,cache));if(doc)await compare(doc);
 }
 return {state:partial?'partial' as const:'completed' as const,documents,corrected,missing};
}

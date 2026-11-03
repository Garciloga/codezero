/**
 * Stripe tax ledger: turns Stripe invoices, credit notes, payment-mode Checkout
 * Sessions and refunds into fiscal snapshots in minor units.
 *
 * Stripe is the source of truth. Nothing here computes a tax rate, applies a
 * fixed percentage or changes a price: every amount is copied from Stripe and
 * only checked for internal consistency (mismatches are flagged for review,
 * never "corrected").
 */
export type TaxKind='invoice'|'credit_note'|'checkout_session'|'refund';
export type TaxLine={
 amount:number;taxable_amount:number|null;inclusive:boolean;
 rate_id:string|null;display_name:string|null;jurisdiction:string|null;country:string|null;state:string|null;
 tax_type:string|null;percentage:number|null;taxability_reason:string|null;
};
export type TaxDocument={
 stripe_id:string;kind:TaxKind;livemode:boolean;
 customer_id:string|null;invoice_id:string|null;subscription_id:string|null;payment_intent_id:string|null;
 number:string|null;currency:string;status:string;billing_reason:string|null;
 subtotal:number;discount:number;tax:number;tax_inclusive:number;tax_exclusive:number;total:number;amount_paid:number;
 has_proration:boolean;automatic_tax:string|null;customer_tax_exempt:string|null;customer_country:string|null;
 tax_lines:TaxLine[];review_reasons:string[];refund_ids:string[];
 issued_at:string;paid_at:string|null;source_created:number;
};
type O=Record<string,unknown>;
const obj=(v:unknown):O|null=>v&&typeof v==='object'&&!Array.isArray(v)?v as O:null;
const int=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)?v:null;
const str=(v:unknown,max=120)=>typeof v==='string'&&v.length>0?v.slice(0,max):null;
const idOf=(v:unknown)=>typeof v==='string'?v:str(obj(v)?.id);
const iso=(s:unknown)=>{const n=int(s);return n&&n>0?new Date(n*1000).toISOString():null;};
const arr=(v:unknown)=>Array.isArray(v)?v:[];
const sum=(xs:{amount:number}[])=>xs.reduce((s,x)=>s+x.amount,0);

/** Normalizes one tax amount from any Stripe shape (total_taxes, total_tax_amounts, tax_amounts, breakdown.taxes). */
export function taxLine(raw:unknown,rates:Map<string,O>=new Map()):TaxLine|null{
 const t=obj(raw);if(!t)return null;const amount=int(t.amount);if(amount===null)return null;
 // Current API: total_taxes[].tax_rate_details.tax_rate + tax_behavior. Legacy: tax_rate + inclusive. Checkout: rate.
 const ref=obj(t.tax_rate_details)?.tax_rate??t.tax_rate??t.rate;
 const rid=idOf(ref);const rate=obj(ref)??(rid?rates.get(rid)??null:null);
 const inclusive=t.tax_behavior==='inclusive'||t.inclusive===true||(t.tax_behavior===undefined&&t.inclusive===undefined&&rate?.inclusive===true);
 const pct=typeof rate?.effective_percentage==='number'?rate.effective_percentage:typeof rate?.percentage==='number'?rate.percentage:null;
 return {amount,taxable_amount:int(t.taxable_amount),inclusive,rate_id:rid,display_name:str(rate?.display_name,60),
  jurisdiction:str(rate?.jurisdiction,80),country:str(rate?.country,2),state:str(rate?.state,10),tax_type:str(rate?.tax_type,40),
  percentage:pct,taxability_reason:str(t.taxability_reason??rate?.taxability_reason,60)};
}
function taxes(list:unknown[],rates:Map<string,O>){return list.map(t=>taxLine(t,rates)).filter((t):t is TaxLine=>t!==null);}
function split(lines:TaxLine[]){const inc=sum(lines.filter(l=>l.inclusive)),exc=sum(lines.filter(l=>!l.inclusive));return {tax:inc+exc,inc,exc};}
function lineHasProration(l:unknown){const o=obj(l);return o?.proration===true||obj(obj(o?.parent)?.subscription_item_details)?.proration===true||obj(obj(o?.parent)?.invoice_item_details)?.proration===true;}

/** Rate ids referenced by a Stripe object, so the server can expand jurisdiction details read-only. */
export function referencedRateIds(raw:unknown):string[]{
 const o=obj(raw)??{};const ids=new Set<string>();
 for(const t of [...arr(o.total_taxes),...arr(o.total_tax_amounts),...arr(o.tax_amounts)]){const r=obj(t)?.tax_rate_details?obj(obj(t)!.tax_rate_details)?.tax_rate:obj(t)?.tax_rate;if(typeof r==='string')ids.add(r);}
 return [...ids];
}

export function invoiceDocument(raw:unknown,rates:Map<string,O>=new Map()):TaxDocument|null{
 const i=obj(raw);if(!i||typeof i.id!=='string'||!/^in_[A-Za-z0-9_]+$/.test(i.id))return null;
 const currency=str(i.currency,3),subtotal=int(i.subtotal),total=int(i.total),created=int(i.created);
 if(!currency||!/^[a-z]{3}$/.test(currency)||subtotal===null||total===null||!created)return null;
 const totalTaxes=arr(i.total_taxes).length?arr(i.total_taxes):arr(i.total_tax_amounts);
 const lines=taxes(totalTaxes,rates),{tax,inc,exc}=split(lines);
 const discount=sum(arr(i.total_discount_amounts).map(d=>({amount:int(obj(d)?.amount)??0})));
 const parentSub=obj(obj(i.parent)?.subscription_details)?.subscription??i.subscription;
 const paid=obj(i.status_transitions)?.paid_at;
 const review:string[]=[];
 const totalExcl=int(i.total_excluding_tax);
 if(totalExcl!==null&&totalExcl+tax!==total)review.push('TOTAL_EXCLUDING_TAX_MISMATCH');
 if(int(i.tax)!==null&&int(i.tax)!==tax)review.push('TAX_SUM_MISMATCH');
 const autoStatus=str(obj(i.automatic_tax)?.status,40);
 if(obj(i.automatic_tax)?.enabled===true&&autoStatus&&autoStatus!=='complete')review.push('AUTOMATIC_TAX_'+autoStatus.toUpperCase());
 if(arr(obj(i.lines)?.data).length&&obj(i.lines)?.has_more===true)review.push('LINES_TRUNCATED');
 return {stripe_id:i.id,kind:'invoice',livemode:i.livemode===true,customer_id:idOf(i.customer),invoice_id:i.id,
  subscription_id:idOf(parentSub),payment_intent_id:idOf(i.payment_intent),number:str(i.number,60),currency,status:str(i.status,30)??'unknown',
  billing_reason:str(i.billing_reason,40),subtotal,discount,tax,tax_inclusive:inc,tax_exclusive:exc,total,amount_paid:int(i.amount_paid)??0,
  has_proration:arr(obj(i.lines)?.data).some(lineHasProration),automatic_tax:obj(i.automatic_tax)?.enabled===true?autoStatus??'enabled':null,
  customer_tax_exempt:str(i.customer_tax_exempt,10),customer_country:str(obj(i.customer_address)?.country,2)??str(obj(obj(i.customer_shipping)?.address)?.country,2),
  tax_lines:lines,review_reasons:review,refund_ids:[],issued_at:iso(obj(i.status_transitions)?.finalized_at)??iso(created)!,paid_at:iso(paid),source_created:created};
}

/** Refunds a credit note settles: current API `refunds[].refund`, legacy `refund`. */
export function creditNoteRefundIds(c:O){const ids=arr(c.refunds).map(r=>idOf(obj(r)?.refund)).concat(idOf(c.refund)).filter((x):x is string=>!!x&&/^(re|pyr)_/.test(x));return [...new Set(ids)];}
export function creditNoteDocument(raw:unknown,rates:Map<string,O>=new Map()):TaxDocument|null{
 const c=obj(raw);if(!c||typeof c.id!=='string'||!/^cn_[A-Za-z0-9_]+$/.test(c.id))return null;
 const currency=str(c.currency,3),subtotal=int(c.subtotal),total=int(c.total),created=int(c.created);
 if(!currency||!/^[a-z]{3}$/.test(currency)||subtotal===null||total===null||!created)return null;
 const lines=taxes(arr(c.total_taxes).length?arr(c.total_taxes):arr(c.tax_amounts),rates),{tax,inc,exc}=split(lines);
 const discount=sum(arr(c.discount_amounts).map(d=>({amount:int(obj(d)?.amount)??0})))||(int(c.discount_amount)??0);
 const review:string[]=[];const totalExcl=int(c.total_excluding_tax);
 if(totalExcl!==null&&totalExcl+tax!==total)review.push('TOTAL_EXCLUDING_TAX_MISMATCH');
 return {stripe_id:c.id,kind:'credit_note',livemode:c.livemode===true,customer_id:idOf(c.customer),invoice_id:idOf(c.invoice),subscription_id:null,
  payment_intent_id:null,number:str(c.number,60),currency,status:str(c.status,30)??'unknown',billing_reason:str(c.reason,40),
  subtotal,discount,tax,tax_inclusive:inc,tax_exclusive:exc,total,amount_paid:0,has_proration:false,automatic_tax:null,
  customer_tax_exempt:null,customer_country:null,tax_lines:lines,review_reasons:review,refund_ids:creditNoteRefundIds(c),issued_at:iso(created)!,paid_at:null,source_created:created};
}

/** Only payment-mode sessions without an invoice: subscription and invoiced sessions are recorded from their invoice. */
export function checkoutDocument(raw:unknown):TaxDocument|null{
 const s=obj(raw);if(!s||typeof s.id!=='string'||!/^cs_[A-Za-z0-9_]+$/.test(s.id)||s.mode!=='payment'||s.invoice)return null;
 const currency=str(s.currency,3),subtotal=int(s.amount_subtotal),total=int(s.amount_total),created=int(s.created),td=obj(s.total_details)??{};
 if(!currency||!/^[a-z]{3}$/.test(currency)||subtotal===null||total===null||!created)return null;
 const lines=taxes(arr(obj(td.breakdown)?.taxes),new Map()),{inc,exc}=split(lines),tax=int(td.amount_tax)??0,discount=int(td.amount_discount)??0;
 const review:string[]=[];if(lines.length&&inc+exc!==tax)review.push('TAX_SUM_MISMATCH');if(tax&&!lines.length)review.push('TAX_BREAKDOWN_MISSING');
 const paid=s.payment_status==='paid';
 return {stripe_id:s.id,kind:'checkout_session',livemode:s.livemode===true,customer_id:idOf(s.customer),invoice_id:null,subscription_id:null,
  payment_intent_id:idOf(s.payment_intent),number:null,currency,status:paid?'paid':str(s.payment_status,30)??'unknown',billing_reason:'checkout_payment',
  subtotal,discount,tax,tax_inclusive:inc,tax_exclusive:lines.length?exc:tax,total,amount_paid:paid?total:0,has_proration:false,
  automatic_tax:obj(s.automatic_tax)?.enabled===true?str(obj(s.automatic_tax)?.status,40)??'enabled':null,customer_tax_exempt:str(obj(s.customer_details)?.tax_exempt,10),
  customer_country:str(obj(obj(s.customer_details)?.address)?.country,2),tax_lines:lines,review_reasons:review,refund_ids:[],issued_at:iso(created)!,paid_at:paid?iso(created):null,source_created:created};
}

/**
 * A refund carries no tax split in Stripe. When a credit note covers it, the credit
 * note is the fiscal document; otherwise the refund is kept apart and marked for review
 * instead of estimating its tax with a percentage.
 */
export function refundDocument(raw:unknown,coveredByCreditNote:boolean):TaxDocument|null{
 const r=obj(raw);if(!r||typeof r.id!=='string'||!/^(re|pyr)_[A-Za-z0-9_]+$/.test(r.id))return null;
 const amount=int(r.amount),currency=str(r.currency,3),created=int(r.created);
 if(amount===null||!currency||!/^[a-z]{3}$/.test(currency)||!created)return null;
 return {stripe_id:r.id,kind:'refund',livemode:r.livemode===true,customer_id:null,invoice_id:null,subscription_id:null,payment_intent_id:idOf(r.payment_intent),
  number:null,currency,status:str(r.status,30)??'unknown',billing_reason:str(r.reason,40),subtotal:amount,discount:0,tax:0,tax_inclusive:0,tax_exclusive:0,
  total:amount,amount_paid:0,has_proration:false,automatic_tax:null,customer_tax_exempt:null,customer_country:null,tax_lines:[],
  refund_ids:[],review_reasons:coveredByCreditNote?[]:['REFUND_WITHOUT_CREDIT_NOTE'],issued_at:iso(created)!,paid_at:null,source_created:created};
}

/** Operation type shown in the CRM: renewal, plan change/proration, first purchase, one-time, etc. */
export function operationLabel(d:Pick<TaxDocument,'kind'|'billing_reason'|'has_proration'>){
 if(d.kind==='credit_note')return 'Nota de crédito';
 if(d.kind==='refund')return 'Reembolso';
 if(d.kind==='checkout_session')return 'Pago único';
 if(d.billing_reason==='subscription_cycle')return d.has_proration?'Renovación con prorrateo':'Renovación';
 if(d.billing_reason==='subscription_update')return d.has_proration?'Cambio de plan (prorrateo)':'Cambio de suscripción';
 if(d.billing_reason==='subscription_create')return 'Alta de suscripción';
 if(d.has_proration)return 'Factura con prorrateo';
 return 'Factura';
}

type Totals={collected:number;revenue:number;tax:number;tax_inclusive:number;tax_exclusive:number;discounts:number;credit_notes:number;credit_note_tax:number;unallocated_refunds:number;net_revenue:number;net_tax:number;documents:number;review:number;exempt:number;reverse_charge:number};
/**
 * Per-currency KPIs that separate revenue from tax. Counted: paid invoices and paid
 * payment-mode sessions; issued (non-void) credit notes reduce revenue and tax by
 * Stripe's own split; refunds without a credit note are shown apart, never split.
 */
export function taxSummary(docs:Pick<TaxDocument,'kind'|'status'|'currency'|'total'|'tax'|'tax_inclusive'|'tax_exclusive'|'discount'|'review_reasons'|'customer_tax_exempt'>[]){
 const by=new Map<string,Totals>();
 for(const d of docs){
  const t=by.get(d.currency)??{collected:0,revenue:0,tax:0,tax_inclusive:0,tax_exclusive:0,discounts:0,credit_notes:0,credit_note_tax:0,unallocated_refunds:0,net_revenue:0,net_tax:0,documents:0,review:0,exempt:0,reverse_charge:0};
  t.documents++;if(d.review_reasons.length)t.review++;
  if((d.kind==='invoice'||d.kind==='checkout_session')&&d.status==='paid'){
   t.collected+=d.total;t.tax+=d.tax;t.tax_inclusive+=d.tax_inclusive;t.tax_exclusive+=d.tax_exclusive;t.revenue+=d.total-d.tax;t.discounts+=d.discount;
   if(d.customer_tax_exempt==='exempt')t.exempt++;if(d.customer_tax_exempt==='reverse')t.reverse_charge++;
  }else if(d.kind==='credit_note'&&d.status==='issued'){t.credit_notes+=d.total-d.tax;t.credit_note_tax+=d.tax;}
  else if(d.kind==='refund'&&d.status==='succeeded'&&d.review_reasons.includes('REFUND_WITHOUT_CREDIT_NOTE'))t.unallocated_refunds+=d.total;
  t.net_revenue=t.revenue-t.credit_notes;t.net_tax=t.tax-t.credit_note_tax;by.set(d.currency,t);
 }
 return [...by.entries()].map(([currency,v])=>({currency,...v}));
}

/** Fields compared during reconciliation: a stored snapshot that differs from Stripe is replaced and reported. */
export function snapshotDiff(stored:Partial<TaxDocument>|null,fresh:TaxDocument){
 if(!stored)return ['missing'];
 return (['status','subtotal','discount','tax','tax_inclusive','tax_exclusive','total','amount_paid','currency'] as const).filter(k=>stored[k]!==fresh[k]);
}

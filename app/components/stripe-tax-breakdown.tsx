import {operationLabel,taxSummary,type TaxDocument,type TaxLine} from '../../lib/stripe-tax-ledger';

export type StoredTaxDocument=Pick<TaxDocument,'stripe_id'|'kind'|'customer_id'|'invoice_id'|'number'|'currency'|'status'|'billing_reason'|'subtotal'|'discount'|'tax'|'tax_inclusive'|'tax_exclusive'|'total'|'amount_paid'|'has_proration'|'automatic_tax'|'customer_tax_exempt'|'customer_country'|'tax_lines'|'review_reasons'|'issued_at'|'paid_at'|'livemode'>;
export const TAX_DOCUMENT_COLUMNS='stripe_id,kind,customer_id,invoice_id,number,currency,status,billing_reason,subtotal,discount,tax,tax_inclusive,tax_exclusive,total,amount_paid,has_proration,automatic_tax,customer_tax_exempt,customer_country,tax_lines,review_reasons,issued_at,paid_at,livemode';
const money=(c:number,currency:string)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:currency.toUpperCase()}).format(Number(c)/100);
const STATUS:Record<string,string>={paid:'Pagada',open:'Pendiente',void:'Anulada',uncollectible:'Incobrable',issued:'Emitida',succeeded:'Reembolsado',pending:'Pendiente',failed:'Fallido',canceled:'Cancelado',unpaid:'Sin pagar'};
const EXEMPT:Record<string,string>={exempt:'Cliente exento',reverse:'Inversión del sujeto pasivo'};
const REASON:Record<string,string>={not_collecting:'Sin registro fiscal en la jurisdicción',not_subject_to_tax:'No sujeto',product_exempt:'Producto exento',customer_exempt:'Cliente exento',reverse_charge:'Inversión del sujeto pasivo',standard_rated:'Tasa general',reduced_rated:'Tasa reducida',zero_rated:'Tasa cero',not_supported:'Jurisdicción no soportada',excluded_territory:'Territorio excluido',jurisdiction_unsupported:'Jurisdicción no soportada',portion_product_exempt:'Exención parcial',portion_reduced_rated:'Tasa reducida parcial',portion_standard_rated:'Tasa general parcial',proportionally_rated:'Tasa proporcional',product_exempt_holiday:'Exención temporal',vat_exempt:'IVA exento'};
function taxName(l:TaxLine){
 const kind=l.tax_type==='vat'?'IVA':l.tax_type==='gst'?'GST':l.tax_type==='sales_tax'?'Sales tax':l.display_name??'Impuesto';
 const where=[l.country,l.state].filter(Boolean).join('-')||l.jurisdiction;
 return `${kind}${l.percentage!==null?` ${l.percentage}%`:''}${where?` · ${where}`:''}`;
}

/** Fiscal breakdown of each Stripe operation exactly as Stripe calculated it. */
export function StripeTaxTable({docs}:{docs:StoredTaxDocument[]}){
 if(!docs.length)return <p>Sin operaciones fiscales registradas desde Stripe.</p>;
 return <div style={{overflowX:'auto'}}><table><thead><tr>{['Fecha','Operación','Referencia','Subtotal','Descuento','Impuestos','Total','Estado'].map(t=><th key={t}>{t}</th>)}</tr></thead>
  <tbody>{docs.map(d=>{const sign=d.kind==='credit_note'||d.kind==='refund'?-1:1;return <tr key={d.stripe_id}>
   <td>{d.issued_at.slice(0,10)}{d.paid_at&&<><br/><span className="muted">Pagado {d.paid_at.slice(0,10)}</span></>}</td>
   <td>{operationLabel(d)}{!d.livemode&&<><br/><span className="muted">Modo prueba</span></>}</td>
   <td><code translate="no">{d.number??d.stripe_id}</code>{d.invoice_id&&d.invoice_id!==d.stripe_id&&<><br/><span className="muted">Factura <code>{d.invoice_id}</code></span></>}{d.customer_id&&<><br/><span className="muted"><code>{d.customer_id}</code></span></>}</td>
   <td>{money(sign*d.subtotal,d.currency)}</td>
   <td>{d.discount?money(-sign*d.discount,d.currency):'—'}</td>
   <td>{d.kind==='refund'?<span>No desglosado por Stripe</span>:<>
     <b>{money(sign*d.tax,d.currency)}</b>
     {(d.tax_lines??[]).map((l,i)=><div key={i} className="muted" style={{fontSize:'.85em'}}>{taxName(l)} · {l.inclusive?'incluido en precio':'adicional al precio'}: {money(sign*l.amount,d.currency)}{l.taxable_amount!==null&&<> sobre {money(sign*l.taxable_amount,d.currency)}</>}{l.taxability_reason&&<> · {REASON[l.taxability_reason]??l.taxability_reason}</>}</div>)}
     {!d.tax&&!d.tax_lines?.length&&<div className="muted" style={{fontSize:'.85em'}}>{d.automatic_tax?'Stripe Tax calculó 0':'Sin impuesto configurado en Stripe'}</div>}
     {d.customer_tax_exempt&&EXEMPT[d.customer_tax_exempt]&&<div className="muted" style={{fontSize:'.85em'}}>{EXEMPT[d.customer_tax_exempt]}{d.customer_country&&` · ${d.customer_country}`}</div>}
   </>}</td>
   <td><b>{money(sign*d.total,d.currency)}</b><br/><span className="muted">{d.currency.toUpperCase()}</span></td>
   <td>{STATUS[d.status]??d.status}{d.review_reasons?.length?<><br/><b role="note">Revisar: {d.review_reasons.join(', ')}</b></>:null}</td>
  </tr>;})}</tbody></table></div>;
}

/** KPIs: revenue (without tax) and tax collected on behalf of authorities, per currency. */
export function StripeTaxKpis({docs}:{docs:StoredTaxDocument[]}){
 const summary=taxSummary(docs);
 if(!summary.length)return <p>Sin operaciones fiscales en el periodo.</p>;
 return <>{summary.map(c=><div className="grid grid3" key={c.currency} style={{marginBlock:12}}>
  <article><p className="muted">Cobrado total ({c.currency.toUpperCase()})</p><strong className="stat">{money(c.collected,c.currency)}</strong></article>
  <article><p className="muted">Ingreso sin impuestos</p><strong className="stat">{money(c.revenue,c.currency)}</strong></article>
  <article><p className="muted">Impuestos cobrados (a enterar)</p><strong className="stat">{money(c.tax,c.currency)}</strong><small className="muted">Incluidos {money(c.tax_inclusive,c.currency)} · Adicionales {money(c.tax_exclusive,c.currency)}</small></article>
  <article><p className="muted">Descuentos aplicados</p><strong className="stat">{money(c.discounts,c.currency)}</strong></article>
  <article><p className="muted">Notas de crédito (ingreso / impuesto)</p><strong className="stat">{money(-c.credit_notes,c.currency)}</strong><small className="muted">Impuesto revertido {money(-c.credit_note_tax,c.currency)}</small></article>
  <article><p className="muted">Ingreso neto · Impuesto neto</p><strong className="stat">{money(c.net_revenue,c.currency)}</strong><small className="muted">Impuesto neto {money(c.net_tax,c.currency)}</small></article>
  {c.unallocated_refunds>0&&<article><p className="muted">Reembolsos sin nota de crédito</p><strong className="stat">{money(-c.unallocated_refunds,c.currency)}</strong><small className="muted">Stripe no desglosa su impuesto; emitir nota de crédito para conciliarlo.</small></article>}
  {(c.review>0||c.exempt>0||c.reverse_charge>0)&&<article><p className="muted">Revisión fiscal</p><strong className="stat">{c.review}</strong><small className="muted">{c.exempt} exentos · {c.reverse_charge} inversión del sujeto pasivo</small></article>}
 </div>)}</>;
}

import Stripe from 'stripe';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';
import {requireOwner} from '../../../../lib/admin';
import {supportSession} from '../../../../lib/support-session';
import {invoiceFinancialView,formatStripeAmount,recurringRunRate} from '../../../../lib/stripe-financial-view';
export const dynamic='force-dynamic';
const id=(v:string|{id:string}|null|undefined)=>typeof v==='string'?v:v?.id;
export default async function OwnerBilling({searchParams}:{searchParams:Promise<{invoice?:string;mode?:string}>}){
 const {data:{user}}=await getServerUser();if(!user||await supportSession())notFound();try{await requireOwner(user.id);}catch{notFound();}
 const params=await searchParams,test=params.mode==='test',key=test?process.env.STRIPE_TEST_SECRET_KEY:process.env.STRIPE_SECRET_KEY;
 const nav=<p><Link href="/admin/direccion">Dirección general</Link> · <Link href="/admin/crm">CRM</Link> · <Link href="/internal/finance/stripe">Conciliación</Link></p>;
 if(!key||(test&&!/^(sk|rk)_test_/.test(key)))return <main className="wrap">{nav}<header className="gx-heading"><h1>Facturación Stripe</h1></header><p role="status">El entorno solicitado no está configurado. No se consultaron operaciones.</p></main>;
 const stripe=new Stripe(key,{maxNetworkRetries:1,timeout:10000});
 try{
 const [invoices,subscriptions]=await Promise.all([stripe.invoices.list({limit:50}),stripe.subscriptions.list({status:'active',limit:100})]);
 const runRate=recurringRunRate(subscriptions.data);
 let detail:Stripe.Invoice|null=null,credits:Stripe.ApiList<Stripe.CreditNote>|null=null,refunds:Stripe.Refund[]=[],partialPayments=false;
 if(params.invoice){if(!/^in_[A-Za-z0-9]+$/.test(params.invoice))notFound();
  detail=await stripe.invoices.retrieve(params.invoice);
  const [notes,payments]=await Promise.all([stripe.creditNotes.list({invoice:detail.id,limit:100}),stripe.invoicePayments.list({invoice:detail.id,limit:10})]);credits=notes;partialPayments=payments.has_more;
  const intents=[...new Set(payments.data.map(p=>id(p.payment.payment_intent)).filter((v):v is string=>Boolean(v)))];
  const refundPages=await Promise.all(intents.map(intent=>stripe.refunds.list({payment_intent:intent,limit:100})));
  for(const result of refundPages){refunds.push(...result.data);partialPayments=partialPayments||result.has_more;}
 }
 const row=detail?invoiceFinancialView(detail):null;
 const rateIds=[...new Set(row?.breakdown.map(t=>t.taxRate).filter((v):v is string=>Boolean(v))??[])];
 const rates=await Promise.all(rateIds.slice(0,20).map(async rateId=>stripe.taxRates.retrieve(rateId)));
 const taxRates=new Map(rates.map(rate=>[rate.id,rate]));
 return <main className="wrap">{nav}<header className="gx-heading"><h1>Facturación e impuestos</h1></header><p>{test?'Stripe Test Mode':'Stripe · consulta de operaciones'} · Solo lectura · Datos consultados directamente en Stripe.</p><p><Link href="/admin/direccion/facturacion?mode=test">Ver Test Mode</Link></p>
 <section className="card"><h2>Ingresos recurrentes contratados</h2><p>MRR: importe recurrente mensual normalizado de suscripciones activas, antes de impuestos y descuentos; excluye consumos variables, cobros únicos y precios con impuestos incluidos cuyo neto requiere conciliación. ARR = MRR × 12. No representa efectivo cobrado.</p>{runRate.currencies.map(c=><p key={c.currency}>{c.currency.toUpperCase()} · MRR {formatStripeAmount(c.mrr,c.currency)} · ARR {formatStripeAmount(c.arr,c.currency)}</p>)}{!runRate.currencies.length&&<p className="gds-empty-inline">Sin importe recurrente computable en esta consulta.</p>}{(subscriptions.has_more||runRate.unsupported>0)&&<p role="status">Resumen parcial: {runRate.unsupported} partidas requieren revisión; se consultan hasta 100 suscripciones.</p>}</section>
 <section className="card"><h2>Últimas facturas</h2><div style={{overflowX:'auto'}}><table><thead><tr>{['Operación / fecha','Estado','Moneda','Subtotal antes de impuestos','Descuentos','Impuestos Stripe','Total factura','Cobrado','Adeudo'].map(t=><th key={t} scope="col">{t}</th>)}</tr></thead><tbody>{invoices.data.map(invoice=>{const r=invoiceFinancialView(invoice),money=(v:number|null)=>formatStripeAmount(v,r.currency);return <tr key={r.id}><td><Link href={'?'+new URLSearchParams({invoice:r.id,...(test?{mode:'test'}:{})})}>{r.id}</Link><br/>{r.created.slice(0,10)}</td><td>{r.status}</td><td>{r.currency.toUpperCase()}</td><td>{money(r.subtotal)}</td><td>{money(r.discounts)}</td><td>{money(r.taxes)}</td><td>{money(r.total)}</td><td>{money(r.paid)}</td><td>{money(r.remaining)}</td></tr>;})}</tbody></table></div>{invoices.has_more&&<p>Vista parcial: últimas 50 facturas.</p>}{!invoices.data.length&&<p className="gds-empty-inline">No hay facturas en este entorno.</p>}</section>
 {row&&<section className="card"><h2>Operación {row.id}</h2><p>{row.invoiceUrl&&<a href={row.invoiceUrl} target="_blank" rel="noopener noreferrer">Factura Stripe</a>} {row.pdf&&<a href={row.pdf} target="_blank" rel="noopener noreferrer">PDF</a>}</p><h3>Desglose fiscal informado por Stripe</h3>{row.breakdown.map((tax,i)=><p key={i}>{tax.taxRate&&taxRates.get(tax.taxRate)?.tax_type==='vat'?'IVA · ':''}{formatStripeAmount(tax.amount,row.currency)} · {tax.behavior==='inclusive'?'Incluido en precio':'Exclusivo'} · {tax.reason} · {tax.taxRate?taxRates.get(tax.taxRate)?.display_name??tax.taxRate:'Sin referencia de tasa'}</p>)}{!row.breakdown.length&&<p>Stripe no informa partidas fiscales. No se infiere IVA a partir del total.</p>}<p>Notas de crédito previas al pago: {formatStripeAmount(row.creditsBeforePayment,row.currency)} · posteriores: {formatStripeAmount(row.creditsAfterPayment,row.currency)}. Pueden incluir ajustes de saldo; no equivalen automáticamente a reembolsos.</p><h3>Notas de crédito</h3>{credits?.data.map(note=><p key={note.id}>{note.number} · {note.status} · {formatStripeAmount(note.amount,note.currency)} · {note.pdf&&<a href={note.pdf} target="_blank" rel="noopener noreferrer">PDF</a>}</p>)}{!credits?.data.length&&<p className="gds-empty-inline">Sin notas de crédito.</p>}<h3>Reembolsos</h3>{refunds.map(refund=><p key={refund.id}>{refund.id} · {refund.status} · {formatStripeAmount(refund.amount,refund.currency)} · {new Date(refund.created*1000).toISOString()}</p>)}{!refunds.length&&<p className="gds-empty-inline">Sin reembolsos en los pagos consultados.</p>}{(credits?.has_more||partialPayments)&&<p role="status">Detalle parcial: hay más pagos, notas o reembolsos.</p>}</section>}
 </main>;
 }catch{console.error('OWNER_STRIPE_FINANCIAL_VIEW_UNAVAILABLE');return <main className="wrap">{nav}<header className="gx-heading"><h1>Facturación Stripe</h1></header><p role="alert">Stripe no respondió. No se muestran importes estimados. Vuelve a intentar.</p></main>;}
}

'use client';
import LocalizedContent from '../../components/localization/client';
import {useLanguage} from '../../components/localization/provider';
import {useCallback,useEffect,useState} from 'react';
type Quote={
 fromPlan:'starter';toPlan:'pro';currency:'mxn'|'usd';
 amountDueCents:number;totalCents:number;creditCents:number;additionalChargeCents:number;
 billingPeriodEnd:string;quotedAt:string;quoteExpiresInSeconds:number;
 previewOnly:true;requiresConfirmation:true;actualChargeScheduled:false;message:string;
 authorizedDiscountPreview?:{percentOff:number;estimatedDiscountCents:number;estimatedAmountDueCents:number;appliedToStripe:false;message:string}|null
};
const formatMoney=(amount:number,currency:'mxn'|'usd',locale:string)=>new Intl.NumberFormat(locale,{style:'currency',currency:currency.toUpperCase()}).format(amount/100);
export default function UpgradeQuoteClient(){
 const {locale}=useLanguage();
 const toMoney=(amount:number,currency:'mxn'|'usd')=>formatMoney(amount,currency,locale==='es'?'es-MX':locale);
 const [quote,setQuote]=useState<Quote|null>(null);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(true);
 const load=useCallback(async(signal?:AbortSignal)=>{
  setLoading(true);setError('');
  try{
   const response=await fetch('/api/p0/upgrade-preview',{credentials:'same-origin',cache:'no-store',signal});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'QUOTE_FAILED');
   if(result.previewOnly!==true||result.actualChargeScheduled!==false||result.fromPlan!=='starter'||result.toPlan!=='pro')
    throw Error('INVALID_QUOTE');
   setQuote(result as Quote);
  }catch(e){
   if(signal?.aborted)return;
   setQuote(null);
   setError(e instanceof Error&&e.message==='UPGRADE_NOT_AVAILABLE'
    ?'La cotización está disponible únicamente para cuentas Starter de prueba.'
    :'No es posible cotizar el cambio en este momento. Verifica que la suscripción y los precios de Stripe Test estén preparados.');
  }finally{if(!signal?.aborted)setLoading(false);}
 },[]);
 useEffect(()=>{const abort=new AbortController();void load(abort.signal);return ()=>abort.abort();},[load]);
 return <LocalizedContent><section className="card" style={{marginTop:20}}>
  <h2>Vista previa de crédito por tiempo sin usar</h2>
  {loading&&<p role="status">Consultando Stripe Test…</p>}
  {error&&<p role="alert" className="notice-error">{error}</p>}
  {quote&&!loading&&<div style={{display:'grid',gap:14}}>
   <p><span className="pill">Starter → Pro</span> · Sin cambio de periodo de facturación</p>
   <div className="grid grid2">
    <div className="card"><p className="muted">Crédito estimado por plan actual</p><h3>{toMoney(Math.abs(quote.creditCents),quote.currency)}</h3><p className="muted">Este importe se descuenta de la factura estimada.</p></div>
    <div className="card"><p className="muted">Cargo proporcional del nuevo plan</p><h3>{toMoney(quote.additionalChargeCents,quote.currency)}</h3></div>
    <div className="card"><p className="muted">Total de factura estimada</p><h3>{toMoney(quote.totalCents,quote.currency)}</h3></div>
    <div className="card"><p className="muted">Importe estimado a pagar</p><h3>{toMoney(quote.amountDueCents,quote.currency)}</h3></div>
   </div>
   {quote.authorizedDiscountPreview&&<section className="card" aria-label="Descuento autorizado estimado">
    <h3>Descuento autorizado por Administración · {quote.authorizedDiscountPreview.percentOff}%</h3>
    <p>Reducción estimada: {toMoney(quote.authorizedDiscountPreview.estimatedDiscountCents,quote.currency)}</p>
    <p>Saldo ilustrativo: {toMoney(quote.authorizedDiscountPreview.estimatedAmountDueCents,quote.currency)}</p>
    <p className="muted">Todavía no se aplica en Stripe. Las cifras finales se calcularán en la factura autorizada; este resumen no permite ejecutar el cambio.</p>
   </section>}
   <p>Tu periodo actual finaliza el <strong>{new Date(quote.billingPeriodEnd).toLocaleDateString(locale==='es'?'es-MX':locale,{day:'numeric',month:'long',year:'numeric'})}</strong>.</p>
   <p className="muted">Importes obtenidos de una vista previa de Stripe Test. Pueden cambiar por impuestos, saldos y nuevas fechas. Esta cotización es informativa, no constituye aceptación ni un cargo.</p>
   <p role="status">La confirmación de upgrades estará disponible después de completar las pruebas de facturación.</p>
  </div>}
  <button type="button" className="btn secondary" onClick={()=>void load()} disabled={loading}>Actualizar cotización</button>
 </section></LocalizedContent>;
}

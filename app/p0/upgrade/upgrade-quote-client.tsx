'use client';
import LocalizedContent from '../../components/localization/client';
import {useLanguage} from '../../components/localization/provider';
import {useCallback,useEffect,useState,useRef} from 'react';
type Quote={
 fromPlan:'starter';toPlan:'pro';currency:'mxn'|'usd';
 amountDueCents:number;totalCents:number;creditCents:number;additionalChargeCents:number;
 billingPeriodEnd:string;quotedAt:string;quoteExpiresInSeconds:number;
 previewOnly:true;requiresConfirmation:true;actualChargeScheduled:false;message:string;mayConfirm?:boolean;
 authorizedDiscountPreview?:{percentOff:number;creditCents:number;estimatedAmountDueCents:number;appliedToStripe:false}|null
};
const formatMoney=(amount:number,currency:'mxn'|'usd',locale:string)=>new Intl.NumberFormat(locale,{style:'currency',currency:currency.toUpperCase()}).format(amount/100);
export default function UpgradeQuoteClient(){
 const {locale}=useLanguage();
 const toMoney=(amount:number,currency:'mxn'|'usd')=>formatMoney(amount,currency,locale==='es'?'es-MX':locale);
 const [quote,setQuote]=useState<Quote|null>(null);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(true);
 const [confirmed,setConfirmed]=useState(false);
 const [submitting,setSubmitting]=useState(false);
 const requestId=useRef<string|null>(null);
 const load=useCallback(async(signal?:AbortSignal)=>{
  setLoading(true);setError('');
  try{
   const response=await fetch('/api/p0/upgrade-preview',{credentials:'same-origin',cache:'no-store',signal});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'QUOTE_FAILED');
   if(result.previewOnly!==true||result.actualChargeScheduled!==false||result.fromPlan!=='starter'||result.toPlan!=='pro')
    throw Error('INVALID_QUOTE');
   setQuote(result as Quote);requestId.current=null;setConfirmed(false);
  }catch(e){
   if(signal?.aborted)return;
   setQuote(null);
   setError(e instanceof Error&&e.message==='UPGRADE_NOT_AVAILABLE'
    ?'La cotización está disponible únicamente para cuentas Starter activas.'
    :'No es posible cotizar el cambio en este momento. Verifica que la suscripción esté activa, pagada y sin cargos pendientes.');
  }finally{if(!signal?.aborted)setLoading(false);}
 },[]);
 useEffect(()=>{const abort=new AbortController();void load(abort.signal);return ()=>abort.abort();},[load]);
 return <LocalizedContent><section className="card" style={{marginTop:20}}>
  <h2>Vista previa de crédito por tiempo sin usar</h2>
  {loading&&<p role="status">Consultando Stripe…</p>}
  {error&&<p role="alert" className="notice-error">{error}</p>}
  {quote&&!loading&&<div style={{display:'grid',gap:14}}>
   <p><span className="pill">Starter → Pro</span> · Sin cambio de periodo de facturación</p>
   <div className="grid grid2">
    <div className="card"><p className="muted">Crédito estimado por plan actual</p><h3>{toMoney(Math.abs(quote.creditCents),quote.currency)}</h3><p className="muted">Este importe se descuenta de la factura estimada.</p></div>
    <div className="card"><p className="muted">Cargo proporcional del nuevo plan</p><h3>{toMoney(quote.additionalChargeCents,quote.currency)}</h3></div>
    <div className="card"><p className="muted">Total de factura estimada</p><h3>{toMoney(quote.totalCents,quote.currency)}</h3></div>
    <div className="card"><p className="muted">Importe estimado a pagar</p><h3>{toMoney(quote.amountDueCents,quote.currency)}</h3></div>
   </div>
   {quote.authorizedDiscountPreview&&<section className="card">
    <h3>Descuento autorizado · {quote.authorizedDiscountPreview.percentOff}%</h3>
    <p>Crédito adicional por decisión del propietario: <strong>{toMoney(quote.authorizedDiscountPreview.creditCents,quote.currency)}</strong></p>
    <p>Total proporcional estimado: <strong>{toMoney(quote.authorizedDiscountPreview.estimatedAmountDueCents,quote.currency)}</strong></p>
    <p className="muted">Solo en esta operación. Las renovaciones de Pro se facturarán al precio normal.</p>
   </section>}
   <p>Tu periodo actual finaliza el <strong>{new Date(quote.billingPeriodEnd).toLocaleDateString(locale==='es'?'es-MX':locale,{day:'numeric',month:'long',year:'numeric'})}</strong>.</p>
   <p className="muted">Importes calculados por Stripe. La vista previa no cobra ni cambia tu plan. En caso de variación se solicitará una nueva cotización.</p>
   {quote.mayConfirm?<div style={{display:'grid',gap:10}}>
    <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Autorizo expresamente el cargo proporcional del cambio Starter → Pro y la renovación mensual al precio normal.</label>
    <button type="button" className="btn" disabled={!confirmed||submitting||loading} onClick={async()=>{
     setSubmitting(true);setError('');
     try{
      if(!requestId.current)requestId.current=crypto.randomUUID();
      const maxAmountDueCents=quote.authorizedDiscountPreview?.estimatedAmountDueCents??quote.amountDueCents;
      const res=await fetch('/api/p0/upgrade',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({requestId:requestId.current,quotedAt:quote.quotedAt,maxAmountDueCents,paymentAuthorization:true})});
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'UPGRADE_UNAVAILABLE');
      if(data.url){window.location.assign(data.url);return;}
      setError('Cambio recibido. Verifica tu factura y el estado del pago en tu cuenta.');
      setConfirmed(false);
     }catch(e){requestId.current=null;setError('No fue posible confirmar el cambio. Actualiza la cotización antes de volver a intentarlo.');}
     finally{setSubmitting(false);}
    }}>{submitting?'Verificando cobro…':'Confirmar cambio y cargo proporcional'}</button>
   </div>:<p role="status">Este entorno solo permite consultar el cálculo.</p>}
  </div>}
  <button type="button" className="btn secondary" onClick={()=>void load()} disabled={loading}>Actualizar cotización</button>
 </section></LocalizedContent>;
}

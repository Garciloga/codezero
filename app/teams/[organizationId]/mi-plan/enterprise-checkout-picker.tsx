'use client';

import LocalizedClient from "../../../components/localization/client";
import {useState,type FormEvent} from 'react';
import { Button, Checkbox } from "../../../ui";

type Offer={
 priceId:string;name:string;interval:'month'|'year';
 unitAmountCents:number;
};
const money=(cents:number)=>new Intl.NumberFormat('es-MX',{
 style:'currency',currency:'MXN',maximumFractionDigits:2
}).format(cents/100);

/** Only owner-cleared prices are passed by the server; Checkout verifies again. */
export default function EnterpriseCheckoutPicker({
 organizationId,offers
}:{organizationId:string;offers:readonly Offer[]}){
 const [priceId,setPriceId]=useState(offers[0]?.priceId??'');
 const [seats,setSeats]=useState(5);
 const [accepted,setAccepted]=useState(false);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState('');
 const offer=offers.find(o=>o.priceId===priceId);
 if(!offer)return null;
 async function handleSubmit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setError('');
  if(!accepted||!Number.isSafeInteger(seats)||seats<5||seats>1000){
   setError('Selecciona al menos cinco empleados y acepta las condiciones.');
   return;
  }
  setLoading(true);
  try{
   const response=await fetch('/api/enterprise-modular/live-checkout',{
    method:'POST',credentials:'same-origin',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({organization_id:organizationId,price_id:priceId,
     seats,request_key:window.crypto.randomUUID(),terms_accepted:true})
   });
   const result=await response.json().catch(()=>({}));
   if(!response.ok||typeof result.url!=='string')
    throw Error('NO_CHECKOUT');
   const target=new URL(result.url);
   if(target.protocol!=='https:'||target.hostname!=='checkout.stripe.com')
    throw Error('CHECKOUT_URL_INVALID');
   window.location.assign(target.href);
  }catch{
   setError('No se pudo abrir el pago. No se hizo ningún cargo; revisa el estado de tu plan e inténtalo de nuevo.');
   setLoading(false);
  }
 }
 return <LocalizedClient><section className="card" aria-label="Contratar Enterprise Modular">
  <h2>Contratar Enterprise Modular</h2>
  <p>Estas tarifas solo se muestran cuando sus módulos están habilitados para contratarse. El acceso se asigna después de confirmar el pago.</p>
  <form onSubmit={handleSubmit} style={{display:'grid',gap:16,maxWidth:600}}>
   <label style={{display:'grid',gap:6}}>
    Modalidad
    <select value={priceId} onChange={e=>setPriceId(e.target.value)}
      disabled={loading} required>
     {offers.map(o=><option key={o.priceId} value={o.priceId}>
      {o.name} · {money(o.unitAmountCents)} por persona / {o.interval==='month'?'mes':'año'}
     </option>)}
    </select>
   </label>
   <label style={{display:'grid',gap:6}}>
    Número de empleados (mínimo 5)
    <input type="number" min={5} max={1000} step={1} value={seats}
      disabled={loading} required
      onChange={e=>setSeats(Number(e.target.value))}/>
   </label>
   <p><strong>Total antes de impuestos: {money(seats*offer.unitAmountCents)}</strong> / {offer.interval==='month'?'mes':'año'}</p>
   <Checkbox isSelected={accepted} isDisabled={loading} onChange={e=>setAccepted(e)} isRequired>Acepto la contratación recurrente, el periodo seleccionado y los impuestos que determine Stripe.</Checkbox>
   <Button type="submit" disabled={!accepted||loading||seats<5||seats>1000||!Number.isSafeInteger(seats)}>
    {loading?'Abriendo pago seguro…':'Continuar al pago seguro'}
   </Button>
   {error&&<p role="alert">{error}</p>}
  </form>
 </section></LocalizedClient>;
}

"use client";
import {useState,type FormEvent} from 'react';
type Offer={key:string;name:string;priceCents:number;currency:string;minSeats:number;maxSeats:number;seatBased:boolean};
export default function CompanyModulesCheckout({organizationId,offers}:{organizationId:string;offers:Offer[]}){
 const [selected,setSelected]=useState<Record<string,number>>({});
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const selection=offers.filter(o=>selected[o.key]>0).map(o=>({key:o.key,quantity:selected[o.key]}));
 const total=selection.reduce((acc,s)=>acc+s.quantity*(offers.find(o=>o.key===s.key)?.priceCents??0),0);
 async function checkout(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setMessage('');
  if(!selection.length)return;
  setBusy(true);
  try{
   const response=await fetch('/api/commercial/checkout',{method:'POST',
    headers:{'Content-Type':'application/json'},credentials:'same-origin',
    body:JSON.stringify({organizationId,selection})});
   const result=await response.json();
   if(!response.ok){setMessage(result.error==='USE_CHANGE_FLOW'
     ?'Ya tienes módulos contratados. Los cambios a una suscripción existente requieren el flujo de modificación de módulos.'
     :'No pudimos preparar este checkout. No se habilitaron módulos ni se generó ningún cobro.');return;}
   if(typeof result.url==='string'&&result.url.startsWith('https://')){location.assign(result.url);return;}
   setMessage('No recibimos una URL de Stripe para confirmar el pago.');
  }catch{setMessage('No pudimos confirmar la solicitud. Consulta tu facturación antes de reintentar.');}
  finally{setBusy(false);}
 }
 return <section className="card">
  <h2>Módulos adicionales disponibles</h2>
  <p>Elige los módulos que necesitas. Su precio se agrega a tu plan empresarial y Stripe confirmará el total con impuestos antes de pagar. Las licencias solo se activan tras el cobro verificado.</p>
  <form onSubmit={checkout} style={{display:'grid',gap:14}}>
   {offers.map(o=><label key={o.key} style={{display:'flex',gap:12,alignItems:'center',flexWrap:'wrap'}}>
    <input type="checkbox" checked={Boolean(selected[o.key])} onChange={e=>setSelected(v=>({...v,[o.key]:e.target.checked?o.minSeats:0}))}/>
    <strong>{o.name}</strong>
    <span>{new Intl.NumberFormat('es-MX',{style:'currency',currency:o.currency.toUpperCase()}).format(o.priceCents/100)} / mes{o.seatBased?' por licencia':''}</span>
    {o.seatBased&&Boolean(selected[o.key])&&<input type="number" min={o.minSeats} max={o.maxSeats} step={1}
     value={selected[o.key]} aria-label={'Licencias de '+o.name}
     onChange={e=>setSelected(v=>({...v,[o.key]:Number(e.target.value)}))}/>}
   </label>)}
   <p><strong>Total estimado de los módulos: {new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(total/100)} / mes, antes de impuestos.</strong></p>
   <button className="btn" type="submit" disabled={busy||!selection.length||selection.some(s=>!Number.isSafeInteger(s.quantity)||s.quantity<(offers.find(o=>o.key===s.key)?.minSeats??1))}>
    {busy?'Preparando checkout…':'Contratar módulos seleccionados'}
   </button>
  </form>
  <p role="status">{message}</p>
 </section>;
}

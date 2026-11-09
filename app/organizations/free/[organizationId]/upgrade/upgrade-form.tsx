"use client";
import {useState,type FormEvent} from 'react';
import {monthlyAmount,type BillingCurrency} from '../../../../../lib/billing-currency';

const ERRORS:Record<string,string>={
 EMAIL_UNVERIFIED:'Verifica tu correo antes de contratar.',
 PLATFORM_OWNER_PRIVATE:'La cuenta propietaria de Garciloga no tiene checkout público. Para contratos internos utiliza Administración.',
 ORGANIZATION_NOT_ELIGIBLE:'La organización ya fue convertida o no tienes permiso para contratarla.',
 SEATS_BELOW_USAGE:'Debes contratar por lo menos tantos usuarios como empleados e invitaciones pendientes.',
 UPGRADE_PROCESSING:'El pago anterior está siendo confirmado. No vuelvas a pagar; consulta tu organización.',
 CHECKOUT_ALREADY_OPEN:'Ya existe una sesión de pago abierta con otra selección. Complétala o deja que expire antes de crear una distinta.',
 RATE_LIMITED:'Demasiadas solicitudes. Intenta más tarde.',
 STRIPE_NOT_CONFIGURED:'El pago no está configurado en este entorno.',
 PRICE_MISMATCH:'El precio configurado no coincide con el catálogo aprobado. No se inició ningún cobro.',
 UPGRADE_CHECKOUT_FAILED:'No pudimos iniciar el cobro. La organización permanece gratuita.',
 UPGRADE_ORDER_UNAVAILABLE:'No pudimos reservar el upgrade. No se habilitó el plan de pago.',
 INVALID_REQUEST:'Revisa el plan, la cantidad de usuarios y la autorización de cobro.'
};
export default function FreeUpgradeForm({organizationId,requestId,minimumSeats,allowUsd,enterpriseAvailable}:{
 organizationId:string;requestId:string;minimumSeats:number;allowUsd:boolean;enterpriseAvailable:boolean;
}){
 const [plan,setPlan]=useState<'starter'|'pro'|'enterprise'>('starter');
 const [currency,setCurrency]=useState<BillingCurrency>('mxn');
 const [seats,setSeats]=useState(minimumSeats);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const effectiveCurrency=plan==='enterprise'?'mxn':currency;
 const monthly=monthlyAmount(plan,effectiveCurrency)*seats;
 const money=(cents:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:effectiveCurrency.toUpperCase()}).format(cents/100);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  setBusy(true);setMessage('');
  try{
   const data=new FormData(event.currentTarget);
   const response=await fetch('/api/organizations/free/upgrade',{method:'POST',body:data,credentials:'same-origin'});
   const result=await response.json();
   if(!response.ok){
    setMessage(ERRORS[result.error]??'No se pudo iniciar el upgrade; no se activó ninguna licencia.');
    return;
   }
   if(typeof result.url==='string'&&result.url.startsWith('https://')){
    window.location.assign(result.url);
    return;
   }
   setMessage('No recibimos confirmación del enlace de pago. No se activó ninguna licencia.');
  }catch{
   setMessage('No pudimos confirmar el checkout. Revisa el estado antes de intentar de nuevo.');
  }finally{setBusy(false);}
 }
 return <section className="card">
  <h2>Personaliza tu plan empresarial</h2>
  <form onSubmit={submit} className="gds-stack-form">
   <input type="hidden" name="organization_id" value={organizationId}/>
   <input type="hidden" name="request_id" value={requestId}/>
   {plan==='enterprise'&&<input type="hidden" name="currency" value="mxn"/>}
   <label>Plan
    <select name="plan" value={plan} onChange={event=>{const next=event.target.value as 'starter'|'pro'|'enterprise';setPlan(next);if(next==='enterprise')setCurrency('mxn');}}>
     <option value="starter">Starter</option><option value="pro">Pro</option>
     {enterpriseAvailable&&<option value="enterprise">Enterprise Base · $40 MXN/empleado/mes</option>}
    </select>
   </label>
   <label>Moneda
    <select name="currency" value={effectiveCurrency} disabled={plan==='enterprise'} onChange={event=>setCurrency(event.target.value as BillingCurrency)}>
     <option value="mxn">Pesos mexicanos (MXN)</option>
     {allowUsd&&plan!=='enterprise'&&<option value="usd">Dólares estadounidenses (USD)</option>}
    </select>
   </label>
   <label>Usuarios totales (incluye al responsable)
    <input name="seats" type="number" min={minimumSeats} max={100000} step={1}
     value={seats} onChange={event=>setSeats(Number(event.target.value))} required/>
   </label>
   {plan==='enterprise'&&<p>Enterprise Base habilita el contrato empresarial y el cupo contratado. Los módulos premium adicionales (Nara, Harkat, Finanzas y bundles) no están incluidos.</p>}
   <p className="gds-callout gds-price-line"><strong>{Number.isSafeInteger(seats)&&seats>=minimumSeats?money(monthly):'Revisa los usuarios'} / mes</strong> antes de los impuestos aplicables, según la configuración de Stripe. Stripe confirmará el monto final.</p>
   <label className="gds-check"><input name="payment_authorization" type="checkbox" value="1" required/>
    Autorizo el cobro mensual recurrente correspondiente a {seats} usuarios, sujeto al total que muestre Stripe.
   </label>
   <label className="gds-check"><input name="permissions_acknowledged" type="checkbox" value="1" required/>
    Entiendo que los roles y permisos empresariales se activan después del pago verificado, y que los módulos adicionales pueden tener precio independiente.
   </label>
   <button className="btn" type="submit" disabled={busy||!Number.isSafeInteger(seats)||seats<minimumSeats}>
    {busy?'Preparando pago…':'Continuar con Stripe'}
   </button>
  </form>
  <p role="status">{message}</p>
 </section>;
}

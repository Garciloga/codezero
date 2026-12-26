"use client";
import {useEffect,useState,type FormEvent} from 'react';
import LocalizedContent from '../../components/localization/client';
import Link from 'next/link';
import {PUBLIC_TERMS_VERSION} from '../../../lib/legal-document-version';
import {usdCentsFromMxn,type BillingCurrency,type CompanySeatPlan} from '../../../lib/billing-currency';
import { Button, TextField } from "../../ui";
export default function SeatPurchase({requestId,prices,existingSubscription,initial,initialCurrency='mxn',usdAvailable=false}:{requestId:string;prices:{name:CompanySeatPlan;cents:number}[];existingSubscription:boolean;initialCurrency?:BillingCurrency;usdAvailable?:boolean;initial?:{company_name:string;plan_name:string;requested_seats:number;status:string}}){
 const [plan,setPlan]=useState(initial?.plan_name??'starter'),[seats,setSeats]=useState(initial?.requested_seats??5),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [billingCurrency,setBillingCurrency]=useState<BillingCurrency>(initialCurrency);
 const visiblePrices=prices.filter(p=>billingCurrency==='mxn'||p.name!=='enterprise');
 const price=visiblePrices.map(p=>({...p,cents:billingCurrency==='usd'?usdCentsFromMxn(p.cents):p.cents})).find(p=>p.name===plan);
 const [discountPreview,setDiscountPreview]=useState<{percentOff:number;discountCents:number;totalCents:number}|null>(null);
 const [amendmentPreview,setAmendmentPreview]=useState<{percentOff:number|null;estimatedDiscountCents:number;estimatedAmountDueCents:number}|null>(null);
 useEffect(()=>{
  const ctrl=new AbortController();
  setDiscountPreview(null);setAmendmentPreview(null);
  if(!price||plan==='enterprise'||!Number.isSafeInteger(seats)||seats<5||seats>100000)return()=>ctrl.abort();
  const qs=new URLSearchParams({plan,currency:billingCurrency,seats:String(seats)});
  if(existingSubscription){
   void fetch('/api/p0/seat-change-preview?'+qs,{signal:ctrl.signal,cache:'no-store',credentials:'same-origin'})
    .then(async res=>res.ok?res.json():null)
    .then(data=>{if(!ctrl.signal.aborted&&data?.previewOnly===true&&Number.isSafeInteger(data.estimatedAmountDueCents))
      setAmendmentPreview({percentOff:data.percentOff,estimatedDiscountCents:data.estimatedDiscountCents,estimatedAmountDueCents:data.estimatedAmountDueCents});}).catch(()=>{});
   return()=>ctrl.abort();
  }
  void fetch('/api/p0/discount-preview?'+qs,{signal:ctrl.signal,cache:'no-store',credentials:'same-origin'})
   .then(async response=>response.ok?response.json():null)
   .then(data=>{if(!ctrl.signal.aborted&&data?.eligible===true&&data?.estimateOnly===true&&Number.isInteger(data.discountCents)&&Number.isInteger(data.totalCents))setDiscountPreview({percentOff:data.percentOff,discountCents:data.discountCents,totalCents:data.totalCents});})
   .catch(()=>{});
  return()=>ctrl.abort();
 },[plan,billingCurrency,seats,price?.cents,existingSubscription]);
 const currency=(c:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:billingCurrency.toUpperCase()}).format(c/100);
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setMessage('');try{
  const form=new FormData(event.currentTarget);form.set('currency',billingCurrency);
  const response=await fetch('/api/stripe/seats',{method:'POST',body:form}),result=await response.json();
  if(!response.ok){setMessage(result.error==='EMAIL_UNVERIFIED'?'Verifica tu correo antes de crear una compañía.':result.error==='SEATS_BELOW_USAGE'?'No puedes contratar menos usuarios que los miembros e invitaciones vigentes.':result.error==='OWNER_PRIVATE'?'El propietario usa la administración de acceso directo.':result.error==='PENDING_PAYMENT'?'Hay un pago o cambio pendiente. Resuélvelo antes de volver a cambiar los seats.':'No pudimos iniciar el cambio. No se habilitaron seats nuevos; revisa tu facturación antes de reintentar.');return;}
  if(result.url){window.location.assign(result.url);return;}
  setMessage('El cambio fue recibido. La organización y el cupo se habilitan después de confirmar el pago. Consulta Mis equipos.');
 }catch{setMessage('No pudimos confirmar el resultado. Revisa tu facturación antes de volver a intentar.');}finally{setBusy(false);}}
 return <LocalizedContent><section className="card"><h2>{initial?'Administrar seats contratados':'Crear plan por seats'}</h2><form className="seat-form" onSubmit={submit}><input type="hidden" name="request_id" value={requestId}/>
 <label>Moneda<select aria-label="Moneda del cobro" value={billingCurrency} disabled={existingSubscription} onChange={e=>{const next=e.target.value as BillingCurrency;setBillingCurrency(next);if(next==='usd'&&plan==='enterprise')setPlan('starter');}}><option value="mxn">MXN</option>{(usdAvailable||initialCurrency==='usd')&&<option value="usd">USD</option>}</select></label>
 {existingSubscription&&<p>La actualización conserva la moneda de tu suscripción.</p>}
 <TextField label="Nombre de organización" name="company_name" maxLength={120} minLength={2} defaultValue={initial?.company_name??''} isRequired /><label>Plan por persona<select name="plan" value={plan} onChange={e=>setPlan(e.target.value)}>{visiblePrices.map(p=><option key={p.name} value={p.name}>{p.name==='starter'?'Starter':p.name==='pro'?'Pro':'Enterprise Base'}</option>)}</select><small>{price&&currency(price.cents)} {billingCurrency.toUpperCase()} / usuario / mes</small>{plan==='enterprise'&&<small>Enterprise Base incluye contrato y cupo empresarial. Los módulos premium no se activan ni se cobran con esta compra.</small>}</label><TextField label="Usuarios totales, incluida tu cuenta" name="seats" value={String(seats ?? "")} onChange={e=>setSeats(Number(e))} isRequired inputMode="numeric" /><div className="seat-summary" aria-live="polite"><strong>{price&&Number.isSafeInteger(seats)&&seats>=5?currency(price.cents*seats):'Elige al menos cinco usuarios'} {billingCurrency.toUpperCase()} / mes</strong><p>{seats} usuarios en total: tu cuenta y {Math.max(0,seats-1)} seats adicionales.</p>
 {amendmentPreview&&<div className="card" role="status" aria-label="Cotización proporcional">
  <p><strong>Cargo proporcional estimado: {currency(amendmentPreview.estimatedAmountDueCents)}</strong></p>
  {amendmentPreview.percentOff!=null&&<p>Autorización del propietario: {amendmentPreview.percentOff}% · Crédito de esta operación: {currency(amendmentPreview.estimatedDiscountCents)}</p>}
  <p className="muted">Solo sobre el cambio actual; no afecta las renovaciones futuras. Verifica el importe en la factura de Stripe.</p>
 </div>}
 {discountPreview&&<div className="card" role="status">
  <p><strong>Descuento autorizado por Administración: {discountPreview.percentOff}%</strong></p>
  <p>Descuento estimado: {currency(discountPreview.discountCents)} · Total ilustrativo: {currency(discountPreview.totalCents)}</p>
  <p className="muted">{existingSubscription
   ?'Referencia sobre mensualidad completa. La ampliación real se factura proporcionalmente y todavía no aplica descuentos automáticamente.'
   :'Estimación de primera mensualidad. El servidor y Stripe confirman el descuento antes del pago.'}</p>
 </div>}</div>
 {existingSubscription&&<p>El cambio se aplica a tu suscripción actual y puede generar un cargo proporcional inmediato. Stripe mostrará la factura si el pago requiere tu intervención. El nuevo cupo solo se concede cuando el pago queda confirmado.</p>}
 <label className="consent"><input name="payment_authorization" value="1" type="checkbox" required/>Autorizo el cobro mensual de los usuarios indicados y el cargo proporcional del cambio, cuando corresponda.</label><label className="consent"><input name="terms_accepted" value="1" type="checkbox" required/>Acepto los <Link href="/terms">Términos</Link> (versión {PUBLIC_TERMS_VERSION}) y las <Link href="/refunds">condiciones de cancelación y reembolsos</Link>; comprendo que los seats se facturan cada mes hasta cancelar la suscripción y que un cambio puede generar un cargo proporcional.</label><label className="consent"><input name="permissions_acknowledged" value="1" type="checkbox" required/>Entiendo que debo asignar roles y configurar permisos de visibilidad en mi organización.</label><Button type="submit" disabled={busy||!price||seats<5}>{busy?'Procesando…':existingSubscription?'Migrar o actualizar seats':'Continuar al pago'}</Button></form><p role="status">{message}</p></section></LocalizedContent>;
}

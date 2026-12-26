"use client";
import LocalizedClient from '../../../components/localization/client';
import { Button, buttonClass, Checkbox } from '../../../ui';
import styles from '../licensing.module.css';
import {useState,type FormEvent} from 'react';
import Link from 'next/link';
import {PUBLIC_TERMS_VERSION} from '../../../../lib/legal-document-version';
type Offer={key:string;name:string;priceCents:number;currency:string;minSeats:number;maxSeats:number;seatBased:boolean};
export default function CompanyModulesCheckout({organizationId,offers,current=[]}:{organizationId:string;offers:Offer[];current?:{key:string;quantity:number}[]}){
 const [selected,setSelected]=useState<Record<string,number>>({});
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [termsAccepted,setTermsAccepted]=useState(false);
 const [preview,setPreview]=useState<{amountDueNowCents:number;currency:string}|null>(null);
 const selection=offers.filter(o=>selected[o.key]>0).map(o=>({key:o.key,quantity:selected[o.key]}));
 const target=[...current,...selection];
 const total=selection.reduce((acc,s)=>acc+s.quantity*(offers.find(o=>o.key===s.key)?.priceCents??0),0);
 async function checkout(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setMessage('');
  if(!selection.length)return;
  if((current.length===0||preview!==null)&&!termsAccepted){
   setMessage('Lee y acepta los términos, la renovación mensual y las condiciones de cancelación antes de confirmar.');
   return;
  }
  setBusy(true);
  try{
   const isChange=current.length>0;
   const response=await fetch(isChange?'/api/commercial/change':'/api/commercial/checkout',{
    method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',
    body:JSON.stringify(isChange?{organizationId,target,confirm:preview!==null,termsAccepted}:{organizationId,selection,termsAccepted})
   });
   const result=await response.json();
   if(!response.ok){
    setMessage('No se pudo preparar la contratación o modificación. No se activaron derechos nuevos; revisa tu suscripción.');
    return;
   }
   if(isChange){
    if(preview===null){
     if(!Number.isSafeInteger(result.amountDueNowCents))throw Error('NO_QUOTE');
     setPreview({amountDueNowCents:result.amountDueNowCents,currency:result.currency??'mxn'});
     setTermsAccepted(false);
     setMessage('Revisa el cargo proporcional estimado y confirma el cambio si estás de acuerdo.');
    }else{
     setPreview(null);
     setMessage('Cambio solicitado. Las nuevas licencias solo estarán disponibles cuando Stripe confirme el pago. Revisa las facturas si se solicita una acción adicional.');
    }
    return;
   }
   if(typeof result.url==='string'&&result.url.startsWith('https://')){location.assign(result.url);return;}
   setMessage('No recibimos una URL de Stripe para confirmar el pago.');
  }catch{setMessage('No pudimos confirmar la solicitud. Consulta tu facturación antes de reintentar.');}
  finally{setBusy(false);}
 }
 return <LocalizedClient><section className={styles.panel}>
  <h2>Módulos adicionales disponibles</h2>
  <p>Elige los módulos que necesitas. Su precio se agrega a tu plan empresarial y Stripe confirmará el total con impuestos antes de pagar. Las licencias solo se activan tras el cobro verificado.</p>
  <form onSubmit={checkout} className={styles.checkoutForm}>
   {offers.map(o=><label key={o.key} className={styles.offer}>
    <input type="checkbox" checked={Boolean(selected[o.key])} onChange={e=>{setPreview(null);setTermsAccepted(false);setSelected(v=>({...v,[o.key]:e.target.checked?o.minSeats:0}));}}/>
    <strong>{o.name}</strong>
    <span>{new Intl.NumberFormat('es-MX',{style:'currency',currency:o.currency.toUpperCase()}).format(o.priceCents/100)} / mes{o.seatBased?' por licencia':''}</span>
    {o.seatBased&&Boolean(selected[o.key])&&<input type="number" min={o.minSeats} max={o.maxSeats} step={1}
     value={selected[o.key]} aria-label={'Licencias de '+o.name}
     onChange={e=>{setPreview(null);setTermsAccepted(false);setSelected(v=>({...v,[o.key]:Number(e.target.value)}));}}/>}
   </label>)}
   <p><strong>Total estimado de los módulos: {new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(total/100)} / mes, antes de impuestos.</strong></p>
   {current.length>0&&<p>Los {current.length} módulos contratados previamente se conservan. Este cambio agrega los seleccionados.</p>}
   {preview&&<p role="status"><strong>Cargo proporcional estimado ahora: {new Intl.NumberFormat("es-MX",{style:"currency",currency:preview.currency.toUpperCase()}).format(preview.amountDueNowCents/100)}.</strong> El valor definitivo dependerá de Stripe y sus impuestos.</p>}
   {(current.length===0||preview!==null)&&<Checkbox className={styles.offer} isSelected={termsAccepted} onChange={e=>setTermsAccepted(e)}><span>He leído y acepto los <Link href="/terms">Términos</Link> (versión {PUBLIC_TERMS_VERSION})
       y las <Link href="/refunds">condiciones de cancelación y reembolsos</Link>.
       Comprendo que los módulos se cobran mensualmente y se renuevan hasta su cancelación.
       {preview!==null?' Confirmo el cambio y el posible cargo proporcional indicado arriba.':''}
      </span></Checkbox>}
   <Button type="submit" disabled={busy||!selection.length||((current.length===0||preview!==null)&&!termsAccepted)||selection.some(s=>!Number.isSafeInteger(s.quantity)||s.quantity<(offers.find(o=>o.key===s.key)?.minSeats??1))}>
    {busy?'Procesando…':current.length>0?(preview?'Confirmar modificación':'Cotizar módulos adicionales'):'Contratar módulos seleccionados'}
   </Button>
  </form>
  <p role="status">{message}</p>
 </section></LocalizedClient>;
}

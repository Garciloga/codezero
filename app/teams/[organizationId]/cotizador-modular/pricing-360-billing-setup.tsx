'use client';
import {useId,useRef,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import styles from './quote.module.css';

export default function Pricing360BillingSetup({organizationId}:{organizationId:string}) {
  const postalInput=useId();
  const router=useRouter();
  const inFlight=useRef(false);
  const [postalCode,setPostalCode]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current||!/^\d{5}$/.test(postalCode)) return;
    inFlight.current=true;
    setBusy(true);
    setMessage('');
    try {
      const response=await fetch('/api/commercial/pricing-v21/live-checkout',{
        method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',
        body:JSON.stringify({action:'setup_billing',organizationId,postalCode}),
      });
      const result=await response.json();
      if (response.ok&&result.ready===true) {
        setMessage('Perfil de facturación guardado.');
        router.refresh();
      } else {
        setMessage(response.status===409?'Contacta a soporte para revisar el perfil de facturación.':'No se pudo guardar el perfil. Puedes reintentar.');
      }
    } catch {
      setMessage('No se pudo guardar el perfil. Puedes reintentar.');
    } finally {
      inFlight.current=false;
      setBusy(false);
    }
  }

  return <form className={styles.requestArea} onSubmit={submit}>
    <h3>Perfil de facturación de México</h3>
    <label htmlFor={postalInput}>Código postal de facturación</label>
    <input id={postalInput} className={styles.number} type="text" inputMode="numeric" autoComplete="billing postal-code"
      maxLength={5} pattern="[0-9]{5}" required value={postalCode} onChange={event=>setPostalCode(event.target.value)}/>
    <p>Stripe usará el código postal para preparar la facturación. Podrás revisar el total antes de pagar.</p>
    <button type="submit" disabled={busy||!/^\d{5}$/.test(postalCode)}>{busy?'Guardando…':'Guardar perfil de facturación'}</button>
    {message&&<p role="status">{message}</p>}
  </form>;
}

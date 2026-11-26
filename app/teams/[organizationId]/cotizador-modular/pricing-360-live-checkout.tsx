'use client';
import {useRef,useState} from 'react';
import catalog from '../../../../lib/commercial/pricing-360-v2.json';
import styles from './quote.module.css';

export default function Pricing360LiveCheckout({org,plan,interval,seats,baseCents}:{
  org:string;plan:string;interval:'month'|'year';seats:number;baseCents:number;
}) {
  const [accepted,setAccepted]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const inFlight=useRef(false);
  async function submit() {
    if (!accepted||inFlight.current) return;
    inFlight.current=true;
    setBusy(true);
    setMessage('');
    try {
      const storageKey=['gc:v21:live',org,plan,interval,seats,catalog.checkoutConsentVersion].join(':');
      let requestKey=sessionStorage.getItem(storageKey);
      if (!requestKey) {
        requestKey=crypto.randomUUID();
        sessionStorage.setItem(storageKey,requestKey);
      }
      const response=await fetch('/api/commercial/pricing-v21/live-checkout',{
        method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',
        body:JSON.stringify({organizationId:org,requestKey,plan,interval,seats,consentVersion:catalog.checkoutConsentVersion}),
      });
      const result=await response.json();
      if (response.status===410 && result.error==='V21_ORDER_EXPIRED') {
        sessionStorage.removeItem(storageKey);
        setAccepted(false);
        setMessage('La sesión venció. Confirma las condiciones para iniciar una nueva.');
        return;
      }
      if (!response.ok||result.grantsEntitlements!==false||typeof result.url!=='string'
        || !/^https:\/\/checkout\.stripe\.com\/(?:c|g)\/pay\/cs_live_[A-Za-z0-9]+(?:[?#].*)?$/.test(result.url)) {
        setMessage(response.status===409?'Ya existe una orden. Contacta a soporte para revisar su estado.':'No se pudo preparar la sesión. Puedes reintentar con la misma selección.');
        return;
      }
      window.location.assign(result.url);
    } catch {
      setMessage('No se pudo preparar la sesión. Puedes reintentar con la misma selección.');
    } finally {
      inFlight.current=false;
      setBusy(false);
    }
  }
  const amount=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(baseCents/100);
  return <div className={styles.requestArea}>
    <h3>Contratación empresarial</h3>
    <div className={styles.requestConsent}>
      <label><input type="checkbox" checked={accepted} disabled={busy} onChange={event=>setAccepted(event.target.checked)}/>
        <span>Acepto continuar a Stripe para revisar una suscripción de {seats} licencias por {amount} MXN {interval==='year'?'al año':'al mes'}, antes de impuestos. La suscripción se renueva automáticamente según el periodo elegido.</span>
      </label>
      <a href="/refunds">Consultar cancelaciones y reembolsos</a>
      <button type="button" disabled={!accepted||busy} onClick={submit}>{busy?'Preparando sesión…':'Continuar a Stripe'}</button>
    </div>
    {message&&<p role="status">{message}</p>}
  </div>;
}

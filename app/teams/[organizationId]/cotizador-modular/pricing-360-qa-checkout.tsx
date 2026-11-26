'use client';
import {useRef,useState} from 'react';
import styles from './quote.module.css';
export default function Pricing360QaCheckout({org,plan,interval,seats,baseCents}:{org:string;plan:string;interval:'month'|'year';seats:number;baseCents:number}){
 const [accepted,setAccepted]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const inFlight=useRef(false);
 async function submit(){
  if(!accepted||inFlight.current)return;inFlight.current=true;setBusy(true);setMessage('');
  try{
   const storageKey='gc:v21:qa:'+org+':'+plan+':'+interval+':'+seats;
   let requestKey=sessionStorage.getItem(storageKey);if(!requestKey){requestKey=crypto.randomUUID();sessionStorage.setItem(storageKey,requestKey)}
   const r=await fetch('/api/commercial/pricing-v21/qa-checkout',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',body:JSON.stringify({organizationId:org,requestKey,plan,interval,seats,accepted:true})});
   const data=await r.json();
   if(!r.ok||data.testOnly!==true||data.grantsEntitlements!==false||typeof data.url!=='string'||!/^https:\/\/checkout\.stripe\.com\/(?:c\/pay|g\/pay)\/cs_test_[A-Za-z0-9]+(?:[?#].*)?$/.test(data.url)){setMessage(r.status===409?'Ya existe una orden. Recarga y revisa el estado de contratación.':'No se pudo preparar la sesión de prueba. No se ha confirmado ningún pago.');return}
   window.location.assign(data.url);
  }catch{setMessage('No se pudo preparar la sesión. Puedes reintentar sin cambiar la selección.')}finally{inFlight.current=false;setBusy(false)}
 }
 const amount=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(baseCents/100);
 return <div className={styles.requestArea}><h3>Contratación de prueba</h3><div className={styles.requestConsent}><label><input type="checkbox" checked={accepted} disabled={busy} onChange={e=>setAccepted(e.target.checked)}/><span>Acepto crear una orden de prueba de {seats} licencias por {amount} MXN {interval==='year'?'al año':'al mes'}, antes de impuestos. No se usará dinero real, no se activarán licencias y usaré datos de tarjeta de prueba.</span></label><button type="button" disabled={!accepted||busy} onClick={submit}>{busy?'Preparando sesión…':'Contratar en Stripe Test'}</button></div>{message&&<p role="status">{message}</p>}</div>
}

'use client';
import LocalizedClient from "../../../components/localization/client";
import {useRef,useState} from 'react';
import styles from './quote.module.css';
import { Button, Checkbox } from "../../../ui";

/** Hidden unless the server explicitly enables Stripe Test sessions in QA. */
export default function EnterpriseStripeTestCheckoutButton({organizationId,quoteId,revision}:{
 organizationId:string;quoteId:string;revision:number;
}){
 const [consent,setConsent]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState<string|null>(null);
 const attempt=useRef<{key:string;token:string}|null>(null);
 const openTestCheckout=async()=>{
  if(!consent||busy)return;
  setBusy(true);setMessage(null);
  const key=organizationId+':'+quoteId+':'+revision;
  if(attempt.current?.key!==key)attempt.current={key,token:crypto.randomUUID()};
  const form=new FormData();
  form.set('organization_id',organizationId);form.set('quote_id',quoteId);
  form.set('expected_revision',String(revision));
  form.set('request_key',attempt.current.token);
  form.set('confirmation','I_AUTHORIZE_TEST_CARD_ONLY');
  form.set('terms_accepted','yes');
  try{
   const response=await fetch('/api/enterprise-modular/test-checkout',{
    method:'POST',credentials:'same-origin',body:form,cache:'no-store'
   });
   if(!response.ok){
    setMessage(response.status===409?'La cotización ya no está aprobada o ha vencido.':
      'Stripe Test no está configurado o disponible. No hubo cobro real.');
    return;
   }
   const data=await response.json() as {url?:string;livemode?:boolean;grantsEntitlements?:boolean};
   if(data.livemode!==false||data.grantsEntitlements!==false||
      !data.url?.startsWith('https://checkout.stripe.com/')){
    setMessage('La respuesta no es una sesión de prueba válida.');
    return;
   }
   window.location.assign(data.url);
  }catch{
   setMessage('Conexión interrumpida. Reintenta con la misma solicitud de prueba.');
  }finally{setBusy(false);}
 };
 return <LocalizedClient><div className={styles.requestConsent}>
  <strong>Stripe Test · Solo tarjetas de prueba</strong>
  <p className={styles.muted}>La cotización está aprobada comercialmente. Este botón
   abre exclusivamente el entorno de prueba de Stripe; no registra cobros reales
   ni habilita licencias. El contrato definitivo requerirá una autorización distinta.</p>
  <Checkbox isSelected={consent} onChange={e=>setConsent(e)} isDisabled={busy}>Confirmo que deseo probar el proceso de pago con una tarjeta de prueba y que
   he revisado las condiciones de esta cotización. No autorizo cargos reales.</Checkbox>
  <Button variant="secondary" disabled={!consent||busy} onClick={openTestCheckout}>
   {busy?'Preparando Stripe Test…':'Abrir Checkout de prueba'}
  </Button>
  {message&&<p role="status" className={styles.notice}>{message}</p>}
 </div></LocalizedClient>;
}

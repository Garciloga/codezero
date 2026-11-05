'use client';
import {useRef,useState} from 'react';
import styles from './cotizaciones.module.css';

/** Proprietor's explicit consent. QA only: real sandbox entitlements, never Live. */
export default function EnterpriseQaActivationControls(props:{
 organizationId:string;quoteId:string;revision:number;
 paidInvoices:readonly {invoiceId:string;totalCents:number;seats:number}[];
}){
 const [invoiceId,setInvoiceId]=useState(props.paidInvoices[0]?.invoiceId??'');
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState<string|null>(null);
 const attempt=useRef<{fingerprint:string;requestKey:string}|null>(null);
 const selected=props.paidInvoices.find(x=>x.invoiceId===invoiceId);
 const submit=async()=>{
  if(busy||!confirmed||!selected)return;
  setBusy(true);setMessage(null);
  const fingerprint=[
   props.organizationId,props.quoteId,props.revision,invoiceId
  ].join(':');
  if(attempt.current?.fingerprint!==fingerprint)
   attempt.current={fingerprint,requestKey:crypto.randomUUID()};
  const form=new FormData();
  form.set('organization_id',props.organizationId);
  form.set('quote_id',props.quoteId);
  form.set('expected_revision',String(props.revision));
  form.set('stripe_invoice_id',invoiceId);
  form.set('request_key',attempt.current.requestKey);
  form.set('confirmation','I_APPROVE_QA_PAID_ENTITLEMENT_ACTIVATION');
  try{
   const res=await fetch('/api/enterprise-modular/qa-paid-activation',{
    method:'POST',body:form,credentials:'same-origin',cache:'no-store'
   });
   if(!res.ok){
    setMessage(res.status===409?
     'Los módulos, pagos o derechos aún no cumplen las condiciones de activación. No se realizó ningún cambio.':
     'No fue posible confirmar el resultado. Puedes reintentar con el mismo identificador sin duplicar la operación.');
    return;
   }
   const result=await res.json() as {
    state?:string;qaOnly?:boolean;touchesLiveBilling?:boolean;
    grantsTestEntitlements?:boolean;organizationId?:string;quoteId?:string;
   };
   if(result.qaOnly!==true||result.touchesLiveBilling!==false||
      result.grantsTestEntitlements!==true||
      result.organizationId!==props.organizationId||
      result.quoteId!==props.quoteId||
      !['applied','already_applied'].includes(result.state??'')){
    setMessage('Respuesta de activación no verificada. Revisa el expediente antes de continuar.');return;
   }
   setMessage(result.state==='already_applied'?
    'Activación de QA ya registrada. No se duplicaron licencias.':
    'Licencias concedidas solo en QA. Los permisos de producción continúan sin cambios.');
   setConfirmed(false);
  }catch{
   setMessage('Respuesta interrumpida. Reintenta la misma operación para comprobar su resultado.');
  }finally{setBusy(false);}
 };
 return <section className={styles.card} aria-label="Activación controlada exclusivamente en QA">
  <h2>Activación de licencias · exclusivamente QA</h2>
  <p className={styles.muted}>Solo se ejecutará si todos los módulos están certificados,
   la factura de prueba está verificada y no hay contratos existentes que deban migrarse.
   La operación modifica permisos reales del <strong>entorno de pruebas</strong>,
   pero nunca habilita cobros ni licencias en producción.</p>
  {props.paidInvoices.length===0?
   <p role="status">Aún no existe una anualidad Stripe Test verificada para esta cotización.</p>:
   <>
    <label htmlFor="qa-paid-invoice">Factura de prueba verificada</label>
    <select id="qa-paid-invoice" value={invoiceId} disabled={busy}
     onChange={e=>{setInvoiceId(e.target.value);setConfirmed(false);}}>
     {props.paidInvoices.map(x=><option key={x.invoiceId} value={x.invoiceId}>
      {x.invoiceId} · {x.seats} licencias
     </option>)}
    </select>
    <label>
     <input type="checkbox" checked={confirmed} disabled={busy}
      onChange={e=>setConfirmed(e.target.checked)}/>
     Confirmo personalmente la activación de licencias de prueba. Entiendo
     que es una acción de acceso en QA, no un contrato o pago de producción.
    </label>
    <div><button type="button" onClick={()=>void submit()}
      disabled={busy||!confirmed||!selected}>
      {busy?'Verificando…':'Autorizar activación exclusivamente en QA'}
    </button></div>
   </>}
  {message&&<p role="status" className={styles.muted}>{message}</p>}
 </section>;
}

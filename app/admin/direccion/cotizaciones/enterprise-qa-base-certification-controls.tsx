'use client';
import {useState} from 'react';
import styles from './cotizaciones.module.css';

export default function EnterpriseQaBaseCertificationControls(props:{
 quoteId:string;initialState:'uncertified'|'certified'|'invalid';
}){
 const [state,setState]=useState(props.initialState);
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState<string|null>(null);
 async function certify(){
  if(busy||state!=='uncertified'||!confirmed)return;
  setBusy(true);setMessage(null);
  const form=new FormData();
  form.set('quote_id',props.quoteId);
  form.set('confirmation','I_CERTIFY_QA_ENTERPRISE_BASE_ONLY');
  try{
   const response=await fetch('/api/enterprise-modular/qa-base-certification',{
    method:'POST',credentials:'same-origin',cache:'no-store',body:form
   });
   if(!response.ok){
    setMessage(response.status===409?
     'El catálogo cambió o la cotización no corresponde al plan base sin módulos. No se certificó.':
     'No fue posible verificar el resultado. Comprueba el expediente antes de reintentar.');
    return;
   }
   const data=await response.json() as {state?:string;qaOnly?:boolean;enablesLiveSales?:boolean};
   if(data.state!=='certified'||data.qaOnly!==true||data.enablesLiveSales!==false){
    setMessage('Resultado de certificación inconsistente.');return;
   }
   setState('certified');
   setMessage('Certificación registrada únicamente para la prueba del plan base.');
   setConfirmed(false);
  }catch{setMessage('Conexión interrumpida. Revisa el estado antes de reintentar.');}
  finally{setBusy(false);}
 }
 return <section className={styles.card} aria-label="Certificación manual de catálogo en QA">
  <h2>Certificación del plan base · QA</h2>
  <p className={styles.muted}>Únicamente valida que el contrato Enterprise existente
   corresponde a las claves <code>plan_enterprise</code> y <code>company_workspace</code>.
   No certifica Workforce, Prisma, Harkat, Finanzas, Nara, precios Live ni sus capacidades.</p>
  {state==='certified'?<p role="status">Plan base certificado en QA. Los módulos adicionales continúan sin certificar.</p>:
   state==='invalid'?<p role="alert">Existe una certificación incompatible con el catálogo. Requiere revisión técnica.</p>:
   <>
    <label>
     <input type="checkbox" checked={confirmed} disabled={busy}
      onChange={e=>setConfirmed(e.target.checked)}/>
     Apruebo exclusivamente esta correspondencia técnica del plan base en QA;
     no autorizo precios ni ventas reales.
    </label>
    <button type="button" disabled={!confirmed||busy}
     onClick={()=>void certify()}>{busy?'Verificando…':'Certificar solamente plan base en QA'}</button>
   </>}
  {message&&<p role="status" className={styles.muted}>{message}</p>}
 </section>;
}

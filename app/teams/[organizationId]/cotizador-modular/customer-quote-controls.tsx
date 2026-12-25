'use client';
import LocalizedClient from "../../../components/localization/client";
import {useEffect,useRef,useState} from 'react';
import {
 type EnterpriseBaseKey,type EnterpriseBundleKey,type EnterpriseModuleKey,
 type EnterpriseQuoteRequest
} from '../../../../lib/enterprise-modular-pricing-proposal.ts';
import styles from './quote.module.css';
import EnterpriseStripeTestCheckoutButton from './test-checkout-button';
import TestSeatPreviewControls from './test-seat-preview-controls';
import { Button, Checkbox } from "../../../ui";

type Selection={base:EnterpriseBaseKey;seats:number;bundle:EnterpriseBundleKey|null;modules:EnterpriseModuleKey[]};
type Draft={quoteId:string;revision:number;state:string;selectionKey:string};
type Summary={quoteId:string;revision:number;state:string;updatedAt:string;expiresAt:string};
const fingerprint=(s:Selection|EnterpriseQuoteRequest)=>
 JSON.stringify([s.base,s.seats,s.bundle??null,[...(s.modules??[])].sort()]);
const stateLabels:Record<string,string>={
 draft:'Borrador',submitted:'Enviada a Garciloga',owner_approved:'Aprobación comercial',
 rejected:'Rechazada',expired:'Vencida',superseded:'Sustituida'
};
const date=(value:string)=>{
 const parsed=Date.parse(value);
 return Number.isFinite(parsed)?new Date(parsed).toLocaleDateString('es-MX',{day:'2-digit',month:'short',year:'numeric'}):'—';
};

/**
 * Customer quote writes are hidden unless the server proves sandbox + schema
 * + explicit quote feature flags. A form submission is NOT a checkout.
 */
export default function CustomerQuoteControls({organizationId,selection,annualPrepayCents,onLoad,testCheckoutEnabled,testSeatPreviewEnabled,qaSeatRequestsEnabled}:{
 organizationId:string;selection:Selection;annualPrepayCents:number;testCheckoutEnabled:boolean;testSeatPreviewEnabled:boolean;qaSeatRequestsEnabled:boolean;
 onLoad:(request:EnterpriseQuoteRequest)=>void;
}){
 const [draft,setDraft]=useState<Draft|null>(null);
 const [consent,setConsent]=useState(false);
 const [items,setItems]=useState<Summary[]>([]);
 const [truncated,setTruncated]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState<string|null>(null);
 const attempt=useRef<{fingerprint:string;requestKey:string;quoteId:string}|null>(null);
 const currentKey=fingerprint(selection);
 const canSubmit=draft?.state==='draft'&&draft.selectionKey===currentKey&&!busy;
 const displayState=draft?stateLabels[draft.state]??draft.state:null;

 async function refreshList(){
  try{
   const res=await fetch('/api/enterprise-modular/customer-quote?organization_id='+encodeURIComponent(organizationId),
    {credentials:'same-origin',cache:'no-store'});
   if(!res.ok)return;
   const payload=await res.json() as {items?:Summary[];truncated?:boolean};
   if(Array.isArray(payload.items)){setItems(payload.items);setTruncated(payload.truncated===true);}
  }catch{/* UI remains usable if the history endpoint is unavailable. */}
 }
 useEffect(()=>{void refreshList();},[organizationId]);

 async function saveDraft(){
  if(busy)return;
  if(draft?.state==='draft'&&draft.selectionKey===currentKey){
   setMessage('El borrador ya contiene esta selección.');return;
  }
  setBusy(true);setMessage(null);
  const action=draft?.state==='draft'?'revise':'create';
  const operationKey=action+':'+(action==='revise'?draft!.quoteId:'new')+
   ':'+(draft?.revision??0)+':'+currentKey;
  // A lost response must reuse BOTH identifiers, so the DB can return
  // the original quote rather than creating a second commercial request.
  if(attempt.current?.fingerprint!==operationKey)
   attempt.current={fingerprint:operationKey,requestKey:crypto.randomUUID(),
    quoteId:action==='revise'?draft!.quoteId:crypto.randomUUID()};
  const quoteId=attempt.current.quoteId;
  const form=new FormData();
  form.set('action',action);form.set('organization_id',organizationId);
  form.set('quote_id',quoteId);form.set('request_key',attempt.current.requestKey);
  if(action==='revise')form.set('expected_revision',String(draft!.revision));
  form.set('base',selection.base);form.set('seats',String(selection.seats));
  form.set('bundle',selection.bundle??'');form.set('modules',JSON.stringify(selection.modules));
  try{
   const response=await fetch('/api/enterprise-modular/customer-quote',{
    method:'POST',body:form,credentials:'same-origin',cache:'no-store'
   });
   if(!response.ok){
    setMessage(response.status===409?'El borrador cambió; vuelve a cargar el expediente.':
     'No se pudo guardar. Puedes reintentar sin generar una nueva solicitud.');
    return;
   }
   const data=await response.json() as {quoteId:string;revision:number;status:string;annualPrepayCents:number};
   if(data.quoteId!==quoteId||!Number.isSafeInteger(data.revision)||
      data.status!=='draft'||data.annualPrepayCents!==annualPrepayCents){
    setMessage('La respuesta no coincide con la selección. Revisa antes de continuar.');return;
   }
   setDraft({quoteId,revision:data.revision,state:'draft',selectionKey:currentKey});
   setConsent(false);attempt.current=null;
   setMessage('Borrador guardado en el entorno de pruebas. No se realizó ningún cobro.');
   await refreshList();
  }catch{setMessage('Sin respuesta del servidor. Reintenta la misma operación para verificar si se guardó.');}
  finally{setBusy(false);}
 }

 async function submitDraft(){
  if(!canSubmit||!consent||!draft)return;
  setBusy(true);setMessage(null);
  const operationKey='submit:'+draft.quoteId+':'+draft.revision;
  if(attempt.current?.fingerprint!==operationKey)
   attempt.current={fingerprint:operationKey,quoteId:draft.quoteId,requestKey:crypto.randomUUID()};
  const form=new FormData();
  form.set('action','submit');form.set('organization_id',organizationId);
  form.set('quote_id',draft.quoteId);form.set('request_key',attempt.current.requestKey);
  form.set('expected_revision',String(draft.revision));
  form.set('consent','CONFIRM_NONBINDING_QUOTE_REVIEW');
  try{
   const response=await fetch('/api/enterprise-modular/customer-quote',{
    method:'POST',body:form,credentials:'same-origin',cache:'no-store'
   });
   if(!response.ok){
    setMessage(response.status===409?'La propuesta cambió o venció. Carga el expediente actualizado.':
     'No se pudo confirmar el envío. Reintenta con el mismo folio, sin realizar cargos.');
    return;
   }
   const data=await response.json() as {quoteId:string;revision:number;status:string;annualPrepayCents:number};
   if(data.quoteId!==draft.quoteId||data.status!=='submitted'||
     data.revision!==draft.revision+1||data.annualPrepayCents!==annualPrepayCents){
    setMessage('No se confirmó la operación. Actualiza el historial antes de continuar.');return;
   }
   setDraft({...draft,state:'submitted',revision:data.revision});
   setConsent(false);attempt.current=null;
   setMessage('Solicitud enviada para revisión comercial de Garciloga. No se cobraron cargos ni activaron módulos.');
   await refreshList();
  }catch{setMessage('La respuesta se interrumpió. Reintenta para consultar el mismo resultado sin duplicarlo.');}
  finally{setBusy(false);}
 }

 async function openSaved(quoteId:string){
  if(busy)return;
  setBusy(true);setMessage(null);
  try{
   const url='/api/enterprise-modular/customer-quote?organization_id='+
    encodeURIComponent(organizationId)+'&quote_id='+encodeURIComponent(quoteId);
   const response=await fetch(url,{credentials:'same-origin',cache:'no-store'});
   if(!response.ok){setMessage('No fue posible abrir este expediente.');return;}
   const data=await response.json() as {item?:{
    quoteId:string;revision:number;state:string;request:EnterpriseQuoteRequest;
    annualPrepayCents:number;amountVerified:boolean
   }};
   if(!data.item||!data.item.amountVerified||data.item.quoteId!==quoteId){
    setMessage('No se pudo verificar el contenido de la cotización.');return;
   }
   onLoad(data.item.request);
   setDraft({quoteId,revision:data.item.revision,state:data.item.state,
    selectionKey:fingerprint(data.item.request)});
   setConsent(false);attempt.current=null;
   setMessage('Expediente recuperado. Revisa la selección antes de enviarla.');
  }catch{setMessage('El expediente no está disponible temporalmente.');}
  finally{setBusy(false);}
 }

 return <LocalizedClient><section className={styles.requestArea} aria-labelledby="quote-request-title">
  <h3 id="quote-request-title">Solicitud comercial · QA</h3>
  <p className={styles.muted}>Guarda una simulación o envíala a revisión. Esta función no formaliza un contrato ni solicita datos de pago.</p>
  {draft&&<p className={styles.muted}>Folio: <code>{draft.quoteId.slice(0,8)}</code> · Revisión {draft.revision} · {displayState}</p>}
  <div className={styles.requestActions}>
   <Button variant="secondary" onClick={saveDraft} disabled={busy}>
    {busy?'Procesando…':draft?.state==='draft'?'Guardar cambios':'Guardar borrador'}
   </Button>
  </div>
  {draft?.state==='draft'&&<div className={styles.requestConsent}>
   <Checkbox isSelected={consent} onChange={e=>setConsent(e)} isDisabled={busy}>Confirmo que deseo enviar esta cotización a revisión comercial. Entiendo que no estoy autorizando un cobro ni comprando una suscripción.</Checkbox>
   <Button variant="secondary" onClick={submitDraft} disabled={!canSubmit||!consent}>Enviar a revisión</Button>
   {draft.selectionKey!==currentKey&&<p className={styles.muted}>Guarda los cambios antes de enviar la cotización.</p>}
  </div>}
  {testCheckoutEnabled&&draft?.state==='owner_approved'&&<EnterpriseStripeTestCheckoutButton
    organizationId={organizationId} quoteId={draft.quoteId} revision={draft.revision}/>}
  {testSeatPreviewEnabled&&draft?.state==='owner_approved'&&
   <TestSeatPreviewControls organizationId={organizationId}
     quoteId={draft.quoteId} originalSeats={selection.seats}
     qaSeatRequestsEnabled={qaSeatRequestsEnabled}/>}
  {message&&<p role="status" className={styles.notice}>{message}</p>}
  <div className={styles.requestHistory}>
   <h4>Mis cotizaciones recientes</h4>
   {items.length===0?<p className={styles.muted}>No hay expedientes recientes disponibles en este entorno.</p>:
    <ul>{items.map(item=><li key={item.quoteId}>
     <span><strong>{stateLabels[item.state]??'Estado pendiente'}</strong>
      <small> · {date(item.updatedAt)} · Rev. {item.revision}</small></span>
     <Button variant="secondary" disabled={busy} onClick={()=>void openSaved(item.quoteId)}>Abrir</Button>
    </li>)}</ul>}
   {truncated&&<p className={styles.muted}>Se muestran únicamente las quince cotizaciones más recientes.</p>}
  </div>
 </section></LocalizedClient>;
}

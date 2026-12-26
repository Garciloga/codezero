'use client';
import {useState} from 'react';
import type {FormEvent} from 'react';
type Module={key:string;label:string};
type Summary={id:string;companyName:string;coreModules:string[];extraModules:string[];seats:number;monthlySeatCents:number;expiresAt:string;monthly:{subtotalCents:number};annual:{subtotalCents:number}};
type PostSale={crm_state:'linked'|'review';crm_reason:string|null;welcome_state:'pending'|'sending'|'accepted'|'review'|'suppressed';attempts:number};
type History=Summary&{state:string;recipientEmail:string;certified:boolean;orderState:string|null;recoveryVerified:boolean;financialReview:boolean;postSale:PostSale|null};
const welcomeLabels:Record<PostSale['welcome_state'],string>={pending:'Pendiente de envío',sending:'En proceso',accepted:'Aceptado por el proveedor',review:'Requiere revisión',suppressed:'Envío omitido'};
const crmReasons:Record<string,string>={CLOSED_LOST_ACCOUNT:'Cuenta cerrada como perdida',MULTIPLE_TENANT_ACCOUNTS:'Varias cuentas vinculadas',POSSIBLE_EXISTING_PROSPECT:'Posible prospecto existente',CRM_NAME_REVIEW:'Revisar nombre de empresa'};
const money=(n:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n/100);
async function request(body:Record<string,unknown>){
 const r=await fetch('/api/commercial/custom-offers',{method:'POST',credentials:'same-origin',cache:'no-store',
  headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await r.json();
 if(!r.ok){
  const messages:Record<string,string>={
   INVALID_REQUEST:'Revisa los campos y el importe.',
   CUSTOM_CERT_MODULE_NOT_RELEASED:'Uno o más módulos todavía no tienen autorización técnica vigente. No se habilitará el cobro.',
   CUSTOM_CERT_OVERLAPPING_RIGHTS:'Los módulos seleccionados comparten permisos. Revisa la combinación antes de continuar.',
   CUSTOM_CERT_DRAFT_REQUIRED:'Solo se puede validar una propuesta vigente en borrador.',
   CUSTOM_CERT_ORDER_EXISTS:'La propuesta ya tiene una contratación asociada. Revisa su estado.',
   CUSTOM_CERT_DUPLICATE_MODULE:'Hay módulos repetidos. Revisa Core y adicionales.'
  };
  throw Error(Object.hasOwn(messages,data.error)?messages[data.error]:'No fue posible completar la operación.');
 }
 return data;
}
export default function OfferBuilder({modules}:{modules:Module[]}){
 const [name,setName]=useState(''),[email,setEmail]=useState(''),[price,setPrice]=useState(''),[seats,setSeats]=useState('5'),[days,setDays]=useState('30');
 const [selection,setSelection]=useState<Record<string,string>>({organization:'core'});
 const [draft,setDraft]=useState<Summary|null>(null),[link,setLink]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false);
 const [history,setHistory]=useState<History[]>([]),[historyLoaded,setHistoryLoaded]=useState(false),[certified,setCertified]=useState(false);
 const [readiness,setReadiness]=useState<Record<string,'authorized'|'pending'|'mismatch'>|null>(null);
 const [reviewNotes,setReviewNotes]=useState<Record<string,string>>({}),[reviewMessage,setReviewMessage]=useState('');
 const cents=Math.round(Number(price)*100),quantity=Number(seats);
 const valid=/^\d+(\.\d{1,2})?$/.test(price)&&Number.isSafeInteger(cents)&&cents>0&&Number.isSafeInteger(quantity)&&quantity>=1&&quantity<=100000&&cents*quantity*12<=99999999;
 const selected=(kind:string)=>modules.filter(m=>selection[m.key]===kind).map(m=>m.key);
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy||!valid||draft)return;
  setBusy(true);setError('');
  try{
   const ttl=Number(days);
   if(!Number.isInteger(ttl)||ttl<1||ttl>90)throw Error('La vigencia debe ser de 1 a 90 días.');
   setDraft(await request({action:'draft',companyName:name,recipientEmail:email,coreModules:selected('core'),
    extraModules:selected('extra'),monthlySeatCents:cents,seats:quantity,expiresAt:new Date(Date.now()+ttl*86400000).toISOString()}));
  }catch(e){setError(e instanceof Error?e.message:'No fue posible guardar.');}finally{setBusy(false);}
 }
 async function issue(){
  if(busy||!draft||link)return;
  setBusy(true);setError('');
  try{
   const result=await request({action:'issue',offerId:draft.id});
   if(typeof result.token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(result.token))throw Error('No se recibió una liga válida.');
   setLink(window.location.origin+'/checkout/propuesta#'+result.token);
  }catch(e){setError(e instanceof Error?e.message:'No fue posible emitir.');}finally{setBusy(false);}
 }
 async function loadReadiness(){
  if(busy)return;setBusy(true);setError('');setReadiness(null);
  try{
   const rows=await request({action:'module_readiness'});
   if(!Array.isArray(rows))throw Error('Disponibilidad de módulos no disponible.');
   setReadiness(Object.fromEntries(rows.filter(r=>typeof r?.key==='string'&&['authorized','pending','mismatch'].includes(r.status)).map(r=>[r.key,r.status])));
  }catch(e){setError(e instanceof Error?e.message:'No fue posible consultar módulos.');}finally{setBusy(false);}
 }
 async function loadHistory(){
  if(busy)return;setBusy(true);setError('');
  try{const rows=await request({action:'list'});if(!Array.isArray(rows))throw Error('Historial no disponible.');setHistory(rows);setHistoryLoaded(true);}
  catch(e){setError(e instanceof Error?e.message:'Historial no disponible.');}finally{setBusy(false);}
 }
 async function certify(){
  if(!draft||busy||link)return;setBusy(true);setError('');
  try{await request({action:'certify',offerId:draft.id});setCertified(true);}
  catch(e){setError(e instanceof Error?e.message:'No fue posible validar los módulos. No se habilitará el cobro.');}finally{setBusy(false);}
 }
 async function resolveFinancial(row:History){
  const note=(reviewNotes[row.id]??'').trim();
  if(busy||note.length<8||!row.financialReview)return;
  setBusy(true);setError('');setReviewMessage('');
  try{
   const r=await request({action:'resolve_financial',offerId:row.id,note});
   setReviewMessage('Incidencias conciliadas: '+r.resolved+'. No se efectuaron reembolsos ni cambios de suscripción. Consulta el historial actualizado.');
   setHistoryLoaded(false);
  }catch{setError('La incidencia sigue abierta: verifica en Stripe que el pago esté recuperado o que el contrato se haya cancelado y conciliado.');}
  finally{setBusy(false);}
 }
 async function retryDelivery(row:History){
  if(busy||row.financialReview||row.orderState!=='paid')return;
  setBusy(true);setError('');setReviewMessage('');
  try{const r=await request({action:'retry_delivery',offerId:row.id});if(!r.fulfilled)throw Error('UNVERIFIED');
   setReviewMessage('Entrega verificada. No se generó un nuevo cobro.');setHistoryLoaded(false);
  }catch{setError('No hay una factura pendiente recuperable o todavía existen bloqueos de entrega.');}
  finally{setBusy(false);}
 }
 async function reissue(row:History){
  if(busy||(row.orderState&&!row.recoveryVerified)||row.state==='canceled')return;setBusy(true);setError('');
  try{const next=await request({action:'reissue',offerId:row.id,expiresAt:new Date(Date.now()+30*86400000).toISOString()});
   setDraft(next);setLink('');setCertified(false);setCopied(false);setName(next.companyName);setEmail(row.recipientEmail);setPrice((next.monthlySeatCents/100).toFixed(2));setSeats(String(next.seats));setDays('30');
   setSelection(Object.fromEntries([...next.coreModules.map((k:string)=>[k,'core']),...next.extraModules.map((k:string)=>[k,'extra'])]));setHistoryLoaded(false);
  }catch{setError('No se pudo recuperar la propuesta. Las contrataciones iniciadas requieren revisión.');}finally{setBusy(false);}
 }
 function reset(){setCertified(false);setDraft(null);setLink('');setCopied(false);setError('');setName('');setEmail('');setPrice('');setSeats('5');setDays('30');setSelection({organization:'core'});}
 return <div style={{display:'grid',gap:16}}>
 <section className="card"><h2>Disponibilidad de módulos</h2><p>Consulta el catálogo vigente antes de validar la propuesta. La autorización de cada módulo no implica que el cobro esté habilitado.</p><button type="button" className="btn secondary" onClick={loadReadiness} disabled={busy}>Consultar disponibilidad</button>{readiness&&<p role="status">{modules.filter(m=>readiness[m.key]==='authorized').length} de {modules.length} módulos autorizados.</p>}</section>
 <form className="card" onSubmit={save}>
 <fieldset disabled={busy||Boolean(draft)} style={{border:0,padding:0,margin:0,display:'grid',gap:12,minWidth:0}}>
 <legend><h2>Datos comerciales</h2></legend>
 <label>Empresa<input required maxLength={200} value={name} onChange={e=>setName(e.target.value)}/></label>
 <label>Correo del administrador autorizado<input type="email" required maxLength={200} value={email} onChange={e=>setEmail(e.target.value)}/></label>
 <label>Precio mensual por colaborador (MXN, antes de IVA)<input required inputMode="decimal" value={price} onChange={e=>setPrice(e.target.value)} placeholder="0.00"/></label>
 <label>Licencias contratadas<input type="number" min={1} max={100000} required value={seats} onChange={e=>setSeats(e.target.value)}/></label>
 <label>Vigencia de la propuesta (días)<input type="number" min={1} max={90} required value={days} onChange={e=>setDays(e.target.value)}/></label>
 <h2>Core y módulos adicionales</h2><p className="muted">Clasifica cada módulo. Incluir un módulo en la propuesta no garantiza que esté disponible para su activación.</p>
 {modules.map(m=><label key={m.key} style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(110px,auto)',gap:10,alignItems:'center'}}>
 <span>{m.label}{readiness&&<small style={{display:'block'}}>{readiness[m.key]==='authorized'?'Autorizado':readiness[m.key]==='mismatch'?'Configuración por revisar':'Pendiente de autorización'}</small>}</span><select aria-label={m.label} disabled={m.key==='organization'||busy||Boolean(draft)} value={selection[m.key]??'none'}
 onChange={e=>setSelection(prev=>({...prev,[m.key]:e.target.value}))}>
 <option value="none">No incluido</option><option value="core">Core</option><option value="extra">Extra</option></select></label>)}
 <button className="btn" disabled={!valid||busy||Boolean(draft)} type="submit">{busy?'Guardando…':'Guardar borrador'}</button>
 </fieldset></form>
 <section className="card"><h2>Resumen de la propuesta</h2>
 <p>{draft?.companyName||name||'Empresa por definir'} · {draft?.seats??(valid?quantity:'—')} licencias</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12}}>
 <div className="card"><h3>Mensual</h3><strong>{draft?money(draft.monthly.subtotalCents):valid?money(cents*quantity):'—'}</strong><p>Más IVA · cada mes</p></div>
 <div className="card"><h3>Anual</h3><strong>{draft?money(draft.annual.subtotalCents):valid?money(cents*quantity*12):'—'}</strong><p>Más IVA · sin descuento · cada año</p></div>
 </div>
 <p className="muted">La propuesta no crea cargos. El pago permanece deshabilitado hasta verificar la entrega de módulos.</p>
 {draft&&!link&&<p><button type="button" className="btn secondary" disabled={busy||certified} onClick={certify}>{certified?'Módulos certificados':'Validar módulos autorizados'}</button></p>}
 {draft&&!link&&<button className="btn" type="button" onClick={issue} disabled={busy}>Emitir liga privada</button>}
 {link&&<div style={{display:'grid',gap:8}}><label>Liga de Garciloga<input value={link} readOnly onFocus={e=>e.target.select()}/></label>
 <button type="button" className="btn secondary" onClick={async()=>{try{await navigator.clipboard.writeText(link);setCopied(true);}catch{setError('Selecciona y copia la liga manualmente.');}}}>{copied?'Liga copiada':'Copiar liga'}</button>
 <p className="muted">Comparte solo con el correo autorizado. La liga se muestra una sola vez; guárdala antes de salir.</p></div>}
 {draft&&<button type="button" className="btn secondary" disabled={busy} onClick={reset}>Nueva propuesta</button>}
 {error&&<p role="alert">{error}</p>}
 </section><section className="card"><h2>Historial y recuperación</h2>
 <button className="btn secondary" type="button" disabled={busy} onClick={loadHistory}>Consultar propuestas</button>
 {reviewMessage&&<p role="status">{reviewMessage}</p>}
 {historyLoaded&&history.length===0&&<p>Sin propuestas registradas.</p>}
 {historyLoaded&&history.map(row=><div key={row.id} style={{borderTop:'1px solid currentColor',padding:'12px 0'}}><strong>{row.companyName}</strong><p>{row.seats} licencias · {money(row.monthly.subtotalCents)} + IVA · {row.state}{row.orderState?' · '+row.orderState:''}</p>
 <p>{row.certified?'Certificada':'Pendiente de certificación'}{row.financialReview?' · Incidencia financiera por revisar':''}{row.recoveryVerified?' · Sesión vencida sin pago, verificada por Stripe':''}</p>
 {row.postSale&&<section aria-label="Seguimiento posventa"><p><strong>Harkat:</strong> {row.postSale.crm_state==='linked'?'Cliente vinculado':'Revisión de vinculación requerida'}{row.postSale.crm_reason?' · '+(crmReasons[row.postSale.crm_reason]??'Revisión manual'):''}</p><p><strong>Bienvenida:</strong> {welcomeLabels[row.postSale.welcome_state]??'Estado pendiente de revisión'} · Intentos: {row.postSale.attempts}/5</p></section>}
 {row.orderState==='paid'&&!row.financialReview&&<button type="button" className="btn secondary" disabled={busy} onClick={()=>retryDelivery(row)}>Reintentar entrega de factura pagada</button>}
 {row.financialReview&&<div style={{display:'grid',gap:8}}><label>Nota de conciliación<textarea minLength={8} maxLength={500} value={reviewNotes[row.id]??''} onChange={e=>setReviewNotes(prev=>({...prev,[row.id]:e.target.value}))}/></label>
 <button type="button" className="btn secondary" disabled={busy||(reviewNotes[row.id]??'').trim().length<8} onClick={()=>resolveFinancial(row)}>Verificar y cerrar incidencia</button><p className="muted">Solo cierra incidencias respaldadas por Stripe. No genera reembolsos ni cancela suscripciones.</p></div>}
 <button type="button" className="btn secondary" disabled={busy||(Boolean(row.orderState)&&!row.recoveryVerified)||row.state==='canceled'} onClick={()=>reissue(row)}>Reemitir con 30 días de vigencia</button></div>)}
 <p className="muted">Reemitir invalida la liga anterior. Una sesión vencida solo se puede reemitir si Stripe confirma que no se pagó ni creó una suscripción. Las demás contrataciones requieren revisión.</p></section></div>;
}

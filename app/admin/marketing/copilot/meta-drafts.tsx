'use client';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import styles from './meta-drafts.module.css';

type Network='facebook'|'instagram';
type Draft={id:string;network:Network;caption:string;mediaUrl:string;scheduledAt:string;
 status:'pending_review'|'approved_hold'|'rejected'|'cancelled';createdAt:string;updatedAt:string;canPublish:false;published:false};
type EditorialEvent={id:string;draftId:string;action:string;fromStatus:string|null;toStatus:string;reason:string|null;at:string;canPublish:false};
type DraftsResponse={drafts:Draft[];events:EditorialEvent[];canPublish:false};
const errorMessages:Record<string,string>={
 INVALID_DRAFT:'Revisa el texto, la URL pública del medio y la fecha objetivo.',
 INVALID_NETWORK:'Solo Facebook e Instagram están disponibles para esta revisión.',
 INVALID_IDEMPOTENCY_KEY:'No se pudo generar el identificador seguro. Actualiza la página.',
 INVALID_CAPTION:'El texto debe tener entre 1 y 2,200 caracteres.',
 INVALID_MEDIA_URL:'Usa una URL HTTPS pública de garciloga.com con imagen o video compatible.',
 MEDIA_REQUIRED:'Instagram requiere imagen o video.',
 INVALID_SCHEDULE:'La fecha debe estar entre 15 minutos y 90 días en el futuro.',
 SENSITIVE_CONTENT:'El texto parece incluir una contraseña o credencial.',
 META_SELECTION_REQUIRED:'Primero verifica una página y guarda la selección de Meta.',
 NETWORK_NOT_SELECTED:'Esta red no fue seleccionada en la autorización de Meta.',
 INSTAGRAM_NOT_LINKED:'Instagram no está vinculado a la página verificada.',
 PERMISSIONS_UNVERIFIED:'Es necesario verificar de nuevo los permisos en Meta.',
 OAUTH_REAUTH_REQUIRED:'La autorización de Meta necesita renovarse.',
 IDEMPOTENCY_CONFLICT:'Una solicitud anterior utiliza ese identificador con otro contenido.',
 DRAFT_STORAGE_UNAVAILABLE:'El almacenamiento seguro de QA no está disponible.',
 QA_ONLY:'Solo es posible guardar borradores en el entorno aislado de Nara QA.',
 RATE_LIMIT:'Se alcanzó el límite de solicitudes. Intenta más tarde.',
 RATE_LIMIT_UNAVAILABLE:'El control de solicitudes no está disponible.',
 UNAUTHORIZED:'Vuelve a iniciar sesión.',
 FORBIDDEN:'Solo la cuenta propietaria puede gestionar estos borradores.',
 EDITORIAL_HISTORY_UNAVAILABLE:'La auditoría editorial no está disponible.',
 EDITORIAL_STORAGE_UNAVAILABLE:'No se pudo registrar la decisión editorial.',
 REVIEW_STATE_CONFLICT:'El borrador ya cambió de estado. Actualiza la lista.',
 REASON_REQUIRED:'Para rechazar, explica el motivo en al menos cinco caracteres.',
 INVALID_REASON:'El motivo debe tener un máximo de 300 caracteres.',
 TARGET_DATE_TOO_SOON:'La fecha objetivo debe seguir al menos 15 minutos en el futuro.',
 META_SELECTION_CHANGED:'La cuenta autorizada cambió. Verifica de nuevo la selección de Meta.',
};
function extractError(data:unknown){
 if(!data||typeof data!=='object'||!('error' in data)||typeof data.error!=='string')return 'No se pudo completar la operación.';
 const message=errorMessages[data.error]||'La solicitud no se pudo completar con seguridad.';
 if('issues' in data&&Array.isArray(data.issues)){
  const explanations=data.issues.filter((issue):issue is string=>typeof issue==='string')
    .map(issue=>errorMessages[issue]||'Corrige un campo del borrador.');
  return explanations.length?Array.from(new Set(explanations)).join(' '):message;
 }
 return message;
}
export default function MetaDraftsPanel({status,selectedNetworks,pageName}:{
 status:string|null;selectedNetworks:string[];pageName:string|null;
}){
 const active=status==='pending_publish_review';
 const networks=(selectedNetworks||[]).filter((item):item is Network=>item==='facebook'||item==='instagram');
 const [network,setNetwork]=useState<Network>(networks.includes('facebook')?'facebook':'instagram');
 const [caption,setCaption]=useState('');
 const [mediaUrl,setMediaUrl]=useState('');
 const [scheduledLocal,setScheduledLocal]=useState('');
 const [drafts,setDrafts]=useState<Draft[]>([]);
 const [events,setEvents]=useState<EditorialEvent[]>([]);
 const [rejectingId,setRejectingId]=useState<string|null>(null);
 const [rejectReason,setRejectReason]=useState('');
 const reviewKeys=useRef(new Map<string,string>());
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const idempotency=useRef<string|null>(null);
 const reset=()=>{idempotency.current=null;setMessage('');setError('');};
 const refresh=useCallback(async()=>{
  const response=await fetch('/api/admin/marketing/copilot/drafts',{cache:'no-store',credentials:'same-origin'});
  const result:unknown=await response.json();
  if(!response.ok)throw Error(extractError(result));
  if(!result||typeof result!=='object'||!('drafts' in result)||
    !Array.isArray(result.drafts)||!('canPublish' in result)||result.canPublish!==false)
    throw Error('La lista de borradores no pudo verificarse.');
  setDrafts((result as DraftsResponse).drafts);
  setEvents(Array.isArray((result as DraftsResponse).events)?(result as DraftsResponse).events:[]);
 },[]);
 useEffect(()=>{
  if(!active||networks.length===0)return;
  let mounted=true;
  setLoading(true);
  refresh().catch(e=>{if(mounted)setError(e instanceof Error?e.message:'Error al cargar borradores.');})
   .finally(()=>{if(mounted)setLoading(false);});
  return()=>{mounted=false;};
 },[active,refresh,selectedNetworks.join(',')]);
 if(!active||networks.length===0)return null;

 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy||!networks.includes(network))return;
  setBusy(true);setError('');setMessage('');
  try{
   if(!scheduledLocal)throw Error('Selecciona la fecha prevista para la publicación.');
   const parsed=new Date(scheduledLocal);
   if(!Number.isFinite(parsed.getTime()))throw Error('La fecha no es válida.');
   if(!idempotency.current)idempotency.current=crypto.randomUUID();
   const response=await fetch('/api/admin/marketing/copilot/drafts',{
    method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({network,caption,mediaUrl,scheduledAt:parsed.toISOString(),idempotencyKey:idempotency.current}),
   });
   const data:unknown=await response.json();
   if(!response.ok)throw Error(extractError(data));
   if(!data||typeof data!=='object'||!('saved' in data)||data.saved!==true||
      !('canPublish' in data)||data.canPublish!==false)throw Error('Respuesta de guardado inesperada.');
   idempotency.current=null;
   setCaption('');setMediaUrl('');setScheduledLocal('');
   setMessage('Borrador guardado para revisión. No se programó ningún envío a Meta.');
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:'No se pudo guardar el borrador.');}
  finally{setBusy(false);}
 }
 async function review(draft:Draft,decision:'approved_hold'|'rejected'){
  if(busy||draft.status!=='pending_review')return;
  const reason=decision==='rejected'?rejectReason.trim():null;
  if(decision==='rejected'&&(!reason||reason.length<5)){
   setError('Escribe un motivo de rechazo de al menos cinco caracteres.');return;
  }
  const key=draft.id+':'+decision;
  if(!reviewKeys.current.has(key))reviewKeys.current.set(key,crypto.randomUUID());
  setBusy(true);setError('');setMessage('');
  try{
   const response=await fetch('/api/admin/marketing/copilot/drafts/review',{
    method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({id:draft.id,decision,reason,idempotencyKey:reviewKeys.current.get(key)}),
   });
   const result:unknown=await response.json();
   if(!response.ok)throw Error(extractError(result));
   if(!result||typeof result!=='object'||!('reviewed' in result)||result.reviewed!==true||
      !('canPublish' in result)||result.canPublish!==false)throw Error('No se confirmó la decisión.');
   reviewKeys.current.delete(key);
   setRejectingId(null);setRejectReason('');
   setMessage(decision==='approved_hold'
    ?'Contenido aprobado editorialmente y RETENIDO en QA. No se publicará ni se ejecutará por fecha.'
    :'Borrador rechazado y decisión registrada en auditoría. No se envió nada a Meta.');
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:'No se pudo registrar la decisión.');}
  finally{setBusy(false);}
 }
 async function cancel(id:string){
  if(busy)return;
  setBusy(true);setError('');setMessage('');
  try{
   const response=await fetch('/api/admin/marketing/copilot/drafts/cancel',{
    method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({id}),
   });
   const data:unknown=await response.json();
   if(!response.ok)throw Error(extractError(data));
   if(!data||typeof data!=='object'||!('cancelled' in data)||data.cancelled!==true)
     throw Error('No se confirmó la cancelación.');
   setMessage('Borrador cancelado en QA. No se envió contenido a Meta.');
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:'No se pudo cancelar el borrador.');}
  finally{setBusy(false);}
 }
 return <section className={styles.shell} aria-labelledby="nara-meta-drafts-heading">
  <div className={styles.header}>
   <div>
    <p className={styles.eyebrow}>Nara Copilot · Etapa 3 · Motor de revisión</p>
    <h2 id="nara-meta-drafts-heading">Contenido directo, bajo tu control</h2>
    <p>Tu conexión con {pageName||'Meta'} permite preparar borradores y decidir su aprobación editorial. La fecha es una intención de publicación: <strong>no existe envío automático activo</strong> y ninguna aprobación habilita envíos a Meta.</p>
   </div>
   <span className={styles.pill}>MODO QA · ENVÍO BLOQUEADO</span>
  </div>
  <div className={styles.layout}>
   <form onSubmit={save} className={styles.form}>
    <h3>Nuevo borrador</h3>
    <label>Red autorizada
     <select value={network} onChange={event=>{setNetwork(event.target.value as Network);reset();}}>
      {networks.map(item=><option key={item} value={item}>{item==='facebook'?'Facebook · Página':'Instagram · Profesional'}</option>)}
     </select>
    </label>
    <label>Texto
     <textarea rows={5} maxLength={2200} required value={caption}
      onChange={event=>{setCaption(event.target.value);reset();}}
      placeholder="Comparte cómo el mapa de decisiones de Garciloga ayuda a las personas y sus equipos a crecer."/>
     <span className={styles.hint}>{caption.length}/2,200 caracteres</span>
    </label>
    <label>Imagen o video público {network==='facebook'?'(opcional)':'(obligatorio)'}
     <input type="url" value={mediaUrl} required={network==='instagram'}
      onChange={event=>{setMediaUrl(event.target.value);reset();}}
      placeholder="https://garciloga.com/api/marketing/media/imagen.png"/>
     <span className={styles.hint}>Solo HTTPS de garciloga.com · PNG, JPG, WebP, MP4 o MOV</span>
    </label>
    <label>Fecha objetivo (sin ejecución automática)
     <input type="datetime-local" required value={scheduledLocal}
      onChange={event=>{setScheduledLocal(event.target.value);reset();}}/>
     <span className={styles.hint}>Se usa la zona horaria de tu navegador. De 15 minutos a 90 días.</span>
    </label>
    <button className={styles.submit} disabled={busy} type="submit">
     {busy?'Guardando…':'Guardar para revisión'}
    </button>
    <p className={styles.hint}>Las aprobaciones permanecen retenidas: sin publicaciones, sin cron de envíos, sin anuncios ni cobros.</p>
   </form>
   <div className={styles.queue}>
    <div className={styles.queueHead}>
     <div><h3>Borradores de revisión</h3><p className={styles.hint}>Registro privado en Supabase QA</p></div>
     <span className={styles.count}>{drafts.filter(d=>d.status==='pending_review').length} pendientes</span>
    </div>
    {loading&&<p role="status">Consultando borradores…</p>}
    {!loading&&drafts.length===0&&<p className={styles.empty}>Aún no has guardado borradores. Crea el primero para revisarlo aquí sin publicarlo.</p>}
    {drafts.map(draft=><article key={draft.id} className={styles.draft}>
     <div className={styles.draftHead}>
      <strong>{draft.network==='facebook'?'Facebook':'Instagram'}</strong>
      <span className={draft.status==='pending_review'?styles.review:draft.status==='approved_hold'?styles.approved:styles.cancelled}>
       {draft.status==='cancelled'?'Cancelado':draft.status==='approved_hold'?'Aprobado · Retenido':draft.status==='rejected'?'Rechazado':'Pendiente de revisión'}
      </span>
     </div>
     <p className={styles.caption}>{draft.caption}</p>
     {draft.mediaUrl&&<p className={styles.hint}>Medio: URL pública de Garciloga</p>}
     <p className={styles.hint}>Fecha objetivo: <time dateTime={draft.scheduledAt}>{new Date(draft.scheduledAt).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'})}</time></p>
     {draft.status==='pending_review'&&<div className={styles.editorialActions}>
      <button type="button" className={styles.approveButton} disabled={busy}
       onClick={()=>void review(draft,'approved_hold')}>Aprobar contenido · Retener</button>
      <button type="button" className={styles.cancelButton} disabled={busy}
       onClick={()=>{setRejectingId(rejectingId===draft.id?null:draft.id);setRejectReason('');}}>
       Rechazar</button>
      <button type="button" className={styles.cancelButton} disabled={busy}
       onClick={()=>void cancel(draft.id)}>Cancelar borrador</button>
     </div>}
     {draft.status==='approved_hold'&&<div className={styles.editorialActions}>
      <p className={styles.hint}>Aprobación editorial, todavía NO autorizada para publicación automática.</p>
      <button type="button" className={styles.cancelButton} disabled={busy}
       onClick={()=>void cancel(draft.id)}>Retirar aprobación</button>
     </div>}
     {rejectingId===draft.id&&draft.status==='pending_review'&&<div className={styles.rejectPanel}>
      <label>Motivo del rechazo
       <textarea maxLength={300} rows={2} value={rejectReason}
        onChange={e=>setRejectReason(e.target.value)} placeholder="Indica qué debe corregirse…"/>
      </label>
      <button type="button" className={styles.rejectConfirm} disabled={busy||rejectReason.trim().length<5}
       onClick={()=>void review(draft,'rejected')}>Confirmar rechazo</button>
     </div>}
     {events.some(e=>e.draftId===draft.id)&&<div className={styles.audit}>
       <strong>Historial verificable</strong>
       {events.filter(e=>e.draftId===draft.id).slice(0,5).map(e=>
        <p key={e.id}>
         <time dateTime={e.at}>{new Date(e.at).toLocaleString('es-MX',{dateStyle:'short',timeStyle:'short'})}</time>
         {' · '}{e.action==='created'?'Creado':e.action==='approved_hold'?'Aprobado y retenido':e.action==='rejected'?'Rechazado':'Cancelado'}
         {e.reason?' · '+e.reason:''}
        </p>)}
     </div>}
    </article>)}
   </div>
  </div>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {message&&<p role="status" className={styles.message}>{message}</p>}
 </section>;
}

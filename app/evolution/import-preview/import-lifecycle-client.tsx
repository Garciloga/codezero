'use client';

import {useRef,useState} from 'react';
import {parseStaffImportCsv} from '../../../lib/future-modules/staff-import-csv';
import styles from './import-preview.module.css';
import ImportHandoffClient from './import-handoff-client';

type Status='prepared'|'approved'|'rejected'|'voided'|'staged'|'rolled_back';
type Decision='approve'|'reject'|'void';
type AuditAction='prepare'|'approve'|'reject'|'void'|'stage'|'rollback';
type Receipt={
 batchId:string;status:Status;revision:number;fingerprint:string;
 expiresAt?:string|null;rowCount?:number;writeEnabled:false;
};
type HistoryEvent={action:AuditAction;revision:number;actorId:string;recordedAt:string};
type BatchHistory={batchId:string;events:HistoryEvent[]};
type MappingSummary={batchId:string;status:'staged'|'rolled_back';
 mappedRows:number;groupThreshold:5;
 groups:{team:string;positionKey:string;count:number}[]};
const batchPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const states:Record<Status,string>={
 prepared:'Pendiente de aprobación',approved:'Aprobación registrada',
 rejected:'Rechazado',voided:'Aprobación anulada',
 staged:'Preparado en staging',rolled_back:'Staging revertido',
};
const events:Record<AuditAction,string>={
 prepare:'Lote preparado',approve:'Aprobación',reject:'Rechazo',
 void:'Anulación',stage:'Staging registrado',rollback:'Reversión',
};
const messages:Record<string,string>={
 NOT_FOUND:'Lote no encontrado o sin permiso.',
 FORBIDDEN:'No se pudo autorizar la solicitud.',
 INVALID_ROWS:'El CSV contiene registros inválidos.',
 INVALID_REQUEST:'Solicitud incorrecta. Revisa el archivo o el identificador.',
 NOT_APPROVED_OR_STALE:'El lote ya no tiene una aprobación vigente o el CSV cambió.',
 INVALID_OR_STALE:'El lote caducó o los datos han cambiado.',
 EXPIRED:'La aprobación ha vencido.',
 RATE_LIMITED:'Demasiadas solicitudes. Inténtalo después.',
 CONFLICT:'El lote cambió. Consulta el estado antes de repetir.',
 TOO_LARGE:'El archivo supera el límite de esta operación.',
 UNAVAILABLE:'Esta operación aún no está disponible en el laboratorio.',
};
const validStatus=(value:unknown):value is Status=>typeof value==='string'&&
 Object.hasOwn(states,value);
function safeReceipt(value:unknown):Receipt|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 if(!batchPattern.test(String(v.batchId))||!validStatus(v.status)||
  !Number.isSafeInteger(v.revision)||typeof v.revision!=='number'||
  v.revision<1||v.revision>4||
  typeof v.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(v.fingerprint)||
  v.writeEnabled!==false)return null;
 if(v.expiresAt!=null&&
  (typeof v.expiresAt!=='string'||!Number.isFinite(Date.parse(v.expiresAt))))
  return null;
 return {batchId:String(v.batchId),status:v.status,revision:v.revision,
  fingerprint:v.fingerprint,writeEnabled:false,
  expiresAt:typeof v.expiresAt==='string'?v.expiresAt:null,
  rowCount:typeof v.rowCount==='number'&&Number.isSafeInteger(v.rowCount)?
   v.rowCount:undefined};
}
function safeHistory(value:unknown):BatchHistory|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 if(!batchPattern.test(String(v.batchId))||!Array.isArray(v.events)||v.events.length>4)return null;
 const entries:HistoryEvent[]=[];
 for(const e of v.events){
  if(!e||typeof e!=='object'||Array.isArray(e))return null;
  const a=e as Record<string,unknown>;
  if(typeof a.action!=='string'||!Object.hasOwn(events,a.action)||
   typeof a.revision!=='number'||!Number.isSafeInteger(a.revision)||
   !batchPattern.test(String(a.actorId))||
   typeof a.recordedAt!=='string'||!Number.isFinite(Date.parse(a.recordedAt)))return null;
  entries.push({action:a.action as AuditAction,revision:a.revision,
   actorId:String(a.actorId),recordedAt:a.recordedAt});
 }
 return {batchId:String(v.batchId),events:entries};
}
async function api(path:string,body:Record<string,unknown>){
 const response=await fetch(path,{method:'POST',cache:'no-store',
  credentials:'same-origin',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(body)});
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok){
  const code=data&&typeof data==='object'&&!Array.isArray(data)?
   (data as Record<string,unknown>).error:null;
  throw Error(typeof code==='string'?(messages[code]??'Operación no disponible.'):
   'No se pudo completar la operación.');
 }
 return data;
}

/** Handles *intents*, not invitations. CSV contents are reread only for the
 * explicit prepare/stage action and never saved in React state/localStorage.
 * Retried operations reuse the same batch/action UUIDs until file reset.
 */
export default function ImportLifecycleClient({organizationId,allowStaging,allowHandoff,allowActivationPreview}:{
 organizationId:string;allowStaging:boolean;allowHandoff:boolean;allowActivationPreview:boolean;
}){
 const file=useRef<HTMLInputElement>(null);
 const batchRef=useRef<string|null>(null);
 const actionsRef=useRef<Record<string,string>>({});
 const [lookup,setLookup]=useState('');
 const [receipt,setReceipt]=useState<Receipt|null>(null);
 const [history,setHistory]=useState<HistoryEvent[]>([]);
 const [mapping,setMapping]=useState<MappingSummary|null>(null);
 const [verifiedForDecision,setVerifiedForDecision]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [problem,setProblem]=useState('');

 const getActionId=(kind:string,batch:string,revision:number)=>{
  const key=batch+':'+kind+':'+revision;
  return actionsRef.current[key]??(actionsRef.current[key]=crypto.randomUUID());
 };
 const reset=()=>{
  batchRef.current=null;actionsRef.current={};
  setReceipt(null);setHistory([]);setMapping(null);setVerifiedForDecision(false);
  setMessage('');setProblem('');
 };
 async function csvRows(){
  const input=file.current?.files?.[0];
  if(!input||!input.name.toLowerCase().endsWith('.csv')||
     input.size===0||input.size>48000)
    throw Error('Selecciona un CSV UTF-8 de hasta 48 KB.');
  const parsed=parseStaffImportCsv(await input.text());
  if(!parsed.ok||parsed.rows.length<1||parsed.rows.length>100)
    throw Error('El CSV no cumple el formato de cuatro columnas o el límite de 100 filas.');
  return parsed.rows;
 }
 async function audit(id:string){
  const response=await fetch('/api/evolution/import-audit?'+
    new URLSearchParams({organization_id:organizationId,batch_id:id}),{
    credentials:'same-origin',cache:'no-store'});
  const data:unknown=await response.json().catch(()=>null);
  if(!response.ok)return;
  const result=safeHistory(data);
  if(result&&result.batchId===id)setHistory(result.events);
 }
async function mappingSummary(id:string){
  if(!allowStaging)return;
  const response=await fetch('/api/evolution/import-stage?'+
   new URLSearchParams({organization_id:organizationId,batch_id:id}),{
   credentials:'same-origin',cache:'no-store'});
  if(!response.ok)return;
  const data:unknown=await response.json().catch(()=>null);
  if(!data||typeof data!=='object'||Array.isArray(data))return;
  const raw=data as Record<string,unknown>;
  if(raw.batchId!==id||!['staged','rolled_back'].includes(String(raw.status))||
    typeof raw.mappedRows!=='number'||!Number.isSafeInteger(raw.mappedRows)||
    raw.mappedRows<0||raw.mappedRows>100||raw.groupThreshold!==5||
    !Array.isArray(raw.groups)||raw.groups.length>100)return;
  const groups:MappingSummary['groups']=[];
  for(const g of raw.groups){
    if(!g||typeof g!=='object'||Array.isArray(g))return;
    const cell=g as Record<string,unknown>;
    if(typeof cell.team!=='string'||cell.team.length>120||
       typeof cell.positionKey!=='string'||!/^[a-z0-9_]{1,80}$/.test(cell.positionKey)||
       typeof cell.count!=='number'||!Number.isSafeInteger(cell.count)||
       cell.count<5||cell.count>100)return;
    groups.push({team:cell.team,positionKey:cell.positionKey,count:cell.count});
  }
  setMapping({batchId:id,status:raw.status as MappingSummary['status'],
   mappedRows:raw.mappedRows,groupThreshold:5,groups});
 }
 async function current(id:string){
  const response=await fetch('/api/evolution/import-plan?'+new URLSearchParams({
   organization_id:organizationId,batch_id:id,
  }),{credentials:'same-origin',cache:'no-store'});
  const data:unknown=await response.json().catch(()=>null);
  if(!response.ok)throw Error(response.status===404?
   messages.NOT_FOUND:messages.UNAVAILABLE);
  const record=safeReceipt(data);
  if(!record||record.batchId!==id)throw Error('El estado del lote no se pudo verificar.');
  setReceipt(record);
  setLookup(id);batchRef.current=id;
  setMapping(null);
  await audit(id);
  if(record.status==='staged'||record.status==='rolled_back')
   await mappingSummary(id);
  return record;
 }
 async function run(operation:()=>Promise<void>){
  if(busy)return;
  setBusy(true);setProblem('');setMessage('');
  try{await operation();}
  catch(e){setProblem(e instanceof Error?e.message:'Operación no disponible.');}
  finally{setBusy(false);}
 }
 const prepare=()=>void run(async()=>{
  const rows=await csvRows();
  const id=batchRef.current??crypto.randomUUID();
  // Persist UUID in an in-memory ref BEFORE the request: if the response is
  // lost, retry will use the same identity instead of creating a new batch.
  batchRef.current=id;
  const result=safeReceipt(await api('/api/evolution/import-plan',{
   action:'prepare',organizationId,batchId:id,rows,
  }));
  if(!result||result.batchId!==id)throw Error('Respuesta de preparación no válida.');
  setReceipt(result);setLookup(id);
  setVerifiedForDecision(true);
  setHistory([]);
  setMessage('La intención quedó registrada. No se han invitado usuarios.');
  await audit(id);
 });
 const decide=(kind:Decision)=>void run(async()=>{
  if(!receipt||!batchPattern.test(receipt.batchId))return;
  if(kind!=='void'&&!verifiedForDecision)
   throw Error('Vuelve a preparar el mismo CSV antes de aprobar o rechazar.');
  const expected=kind==='void'?2:1;
  if(receipt.revision!==expected||
   (kind==='void'&&receipt.status!=='approved')||
   (kind!=='void'&&receipt.status!=='prepared'))
   throw Error('El lote ya no está en el estado requerido.');
  if(!confirm(kind==='approve'?
    '¿Registrar esta aprobación? No crea usuarios ni envía invitaciones.':
    kind==='reject'?'¿Rechazar este lote?':
    '¿Anular la aprobación de este lote?'))return;
  const actionId=getActionId(kind,receipt.batchId,expected);
  const data=await api('/api/evolution/import-plan',{
   action:'decide',organizationId,batchId:receipt.batchId,actionId,
   kind,expectedRevision:expected,fingerprint:receipt.fingerprint,
  });
  const next=safeReceipt(data);
  if(!next||next.batchId!==receipt.batchId)throw Error('Respuesta de aprobación no válida.');
  setReceipt(next);setVerifiedForDecision(false);
  setMessage('Decisión registrada. No se ha realizado ninguna alta de usuario.');
  await audit(receipt.batchId);
 });
 const stage=()=>void run(async()=>{
  if(!allowStaging||!receipt||receipt.status!=='approved')return;
  if(!confirm('¿Preparar el lote aprobado en staging? No enviará invitaciones.'))return;
  const rows=await csvRows();
  const id=receipt.batchId;
  const data=await api('/api/evolution/import-stage',{
   action:'stage',organizationId,batchId:id,
   actionId:getActionId('stage',id,2),rows,
  });
  // Stage receipts intentionally do not contain the original digest. Read
  // the authoritative batch record again through the tenant-scoped reader.
  if(!data||typeof data!=='object'||Array.isArray(data)||
   (data as Record<string,unknown>).status!=='staged')
   throw Error('El staging no devolvió una confirmación válida.');
  await current(id);
  setMessage('Lote preparado en staging. Invitaciones enviadas: 0.');
 });
 const rollback=()=>void run(async()=>{
  if(!allowStaging||!receipt||receipt.status!=='staged')return;
  if(!confirm('¿Revertir este staging? Solo es posible antes de ponerlo en cola.'))return;
  const id=receipt.batchId;
  const data=await api('/api/evolution/import-stage',{
   action:'rollback',organizationId,batchId:id,
   actionId:getActionId('rollback',id,3),
  });
  if(!data||typeof data!=='object'||Array.isArray(data)||
   (data as Record<string,unknown>).status!=='rolled_back')
   throw Error('La reversión no devolvió una confirmación válida.');
  await current(id);
  setMessage('Staging revertido. No se cancelaron invitaciones porque no se enviaron.');
 });
 const lookupBatch=()=>void run(async()=>{
  const id=lookup.trim().toLowerCase();
  if(!batchPattern.test(id))throw Error('Introduce un UUID de lote válido.');
  setVerifiedForDecision(false);
  setHistory([]);
  await current(id);
  setMessage('Estado recuperado sin consultar datos de empleados.');
 });

 return <div className={styles.lifecycle}>
   <p className={styles.help}>
     Gestión de intenciones en laboratorio. Aprobar no invita colaboradores.
     Los archivos se leen nuevamente para cada operación, sin almacenar sus filas en el navegador.
   </p>
   <div className={styles.fileBox}>
     <label htmlFor="evolution-lifecycle-file" className={styles.fileLabel}>CSV para preparar o vincular el lote</label>
     <input id="evolution-lifecycle-file" ref={file} type="file"
       accept=".csv,text/csv" disabled={busy}
       onChange={()=>{setVerifiedForDecision(false);setMessage('');setProblem('');}}/>
     <p className={styles.help}>Máximo 48 KB y 100 registros. El archivo se usa únicamente en la solicitud iniciada.</p>
     <div className={styles.actions}>
       <button className={styles.primary} type="button" disabled={busy}
        onClick={prepare}>{busy?'Procesando…':'Preparar intención'}</button>
       <button className={styles.secondary} type="button" disabled={busy}
        onClick={()=>{reset();if(file.current)file.current.value='';setLookup('');}}>
         Limpiar sesión
       </button>
     </div>
   </div>
   <div className={styles.lookup}>
     <label htmlFor="evolution-batch-lookup" className={styles.fileLabel}>Consultar un lote existente</label>
     <div className={styles.lookupRow}>
       <input id="evolution-batch-lookup" type="text" maxLength={36}
        autoCapitalize="off" autoComplete="off" spellCheck={false}
        placeholder="UUID del lote" value={lookup} disabled={busy}
        onChange={e=>setLookup(e.target.value)}/>
       <button type="button" className={styles.secondary} disabled={busy}
        onClick={lookupBatch}>Consultar estado</button>
     </div>
     <p className={styles.help}>Se muestran metadatos y auditoría del lote, nunca correos ni decisiones individuales.</p>
   </div>
   {problem&&<p role="alert" className={styles.error}>{problem}</p>}
   {message&&<p role="status" className={styles.notice}>{message}</p>}
   {receipt&&<section className={styles.report} aria-label="Estado de intención de importación">
     <div className={styles.reportHeader}>
       <h3>Estado del lote</h3>
       <span className={styles.state}>{states[receipt.status]}</span>
     </div>
     <div className={styles.batchMeta}>
       <div><span>Identificador</span><code>{receipt.batchId}</code></div>
       <div><span>Revisión</span><strong>{receipt.revision}</strong></div>
       <div><span>Huella de control</span><code>{receipt.fingerprint.slice(0,16)}…</code></div>
       {receipt.rowCount!=null&&<div><span>Registros</span><strong>{receipt.rowCount}</strong></div>}
       {receipt.expiresAt&&<div><span>Vencimiento de aprobación</span>
         <time dateTime={receipt.expiresAt}>{new Date(receipt.expiresAt).toLocaleString('es-MX')}</time></div>}
     </div>
     <div className={styles.actions}>
       {receipt.status==='prepared'&&<>
         <button type="button" className={styles.primary}
          disabled={busy||!verifiedForDecision} onClick={()=>decide('approve')}>Aprobar intención</button>
         <button type="button" className={styles.secondary}
          disabled={busy||!verifiedForDecision} onClick={()=>decide('reject')}>Rechazar</button>
       </>}
       {receipt.status==='approved'&&<>
         <button type="button" className={styles.secondary}
          disabled={busy} onClick={()=>decide('void')}>Anular aprobación</button>
         {allowStaging&&<button type="button" className={styles.primary}
          disabled={busy} onClick={stage}>Preparar staging sin invitaciones</button>}
       </>}
       {receipt.status==='staged'&&allowStaging&&<button type="button"
         className={styles.secondary} disabled={busy} onClick={rollback}>
         Revertir staging pendiente</button>}
       <button type="button" className={styles.secondary} disabled={busy}
        onClick={()=>void run(async()=>{await current(receipt.batchId);setMessage('Estado actualizado.');})}>
         Actualizar</button>
     </div>
     {receipt.status==='prepared'&&!verifiedForDecision&&<p className={styles.help}>
       Para aprobar o rechazar, selecciona el CSV original y pulsa «Preparar intención».
       Los controles no se activan solo por conocer el identificador del lote.</p>}
     <p className={styles.disclaimer}>Estado administrativo, no ejecución de altas. Invitaciones enviadas por este flujo: 0.</p>
   </section>}
   {allowHandoff&&receipt?.status==='staged'&&<ImportHandoffClient
     key={receipt.batchId} organizationId={organizationId} batchId={receipt.batchId}
      allowActivationPreview={allowActivationPreview}/>} 
   {mapping&&<section className={styles.report} aria-label="Resumen de equipos y posiciones del lote">
     <div className={styles.reportHeader}>
       <h3>Vinculación de equipos y posiciones</h3>
       <span className={styles.state}>{mapping.mappedRows} registros vinculados</span>
     </div>
     {mapping.status==='rolled_back'?
       <p className={styles.help}>El staging fue revertido. No quedan vínculos pendientes.</p>:
       <p className={styles.help}>
         Cada fila preparada conserva su equipo y su ruta profesional aprobada,
         sin asignar todavía cargos, cuentas ni certificaciones.
       </p>}
     {mapping.groups.length>0&&<div className={styles.tableScroll} role="region"
       tabIndex={0} aria-label="Grupos agregados por equipo y posición">
       <table><thead><tr><th>Equipo</th><th>Posición</th><th>Personas</th></tr></thead>
         <tbody>{mapping.groups.map(g=><tr key={g.team+':'+g.positionKey}>
           <td>{g.team}</td><td>{g.positionKey.replaceAll('_',' ')}</td>
           <td>{g.count}</td></tr>)}</tbody>
       </table>
     </div>}
     {mapping.status==='staged'&&mapping.groups.length===0&&
       <p className={styles.help}>Los grupos pequeños se mantienen privados.</p>}
     <p className={styles.disclaimer}>
       Se muestran únicamente grupos de al menos cinco personas.
       No se publican correos ni identificadores individuales.
     </p>
   </section>}
   {history.length>0&&<section className={styles.report} aria-label="Historial administrativo del lote">
     <div className={styles.reportHeader}><h3>Auditoría</h3>
       <span className={styles.state}>{history.length} eventos</span></div>
     <ol className={styles.history}>
       {history.map(item=><li key={item.revision}>
         <div><strong>{events[item.action]}</strong>
           <span className={styles.help}>Revisión {item.revision}</span></div>
         <time dateTime={item.recordedAt}>
           {new Date(item.recordedAt).toLocaleString('es-MX')}</time>
       </li>)}
     </ol>
     <p className={styles.help}>El historial no incluye CSV, correos, datos de empleados ni claves de reintento.</p>
   </section>}
   {!allowStaging&&<p className={styles.disclaimer}>
      La escritura en staging está desactivada independientemente de la aprobación.
   </p>}
 </div>;
}

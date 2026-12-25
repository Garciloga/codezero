'use client';
import LocalizedClient from '../../../components/localization/client';
import {useState,useRef,useEffect,useCallback} from 'react';
import {useRouter} from 'next/navigation';
import { Button, Checkbox, FileDrop, Select } from '../../../ui';

type Person={user_id:string;display_name:string;role:string};
type Row={target_id:string;successor_id:string|null;reason:string;expected_activated_at?:string|null};
type Preview={capacity:{usedBefore:number;usedAfter:number;seatLimit:number};rows:Row[]};
type Issue={row:number|null;code:string};
type Receipt={requestId:string;actorId:string;createdAt:string;count:number;usedBefore:number|null;usedAfter:number|null};
const issueLabels:Record<string,string>={EMPTY_FILE:'El archivo no contiene personas.',INVALID_HEADERS:'La primera fila debe incluir correo y motivo, sin encabezados repetidos.',INVALID_EMAIL:'El correo no es válido.',DUPLICATE_EMAIL:'El correo está repetido en el archivo.',INVALID_REASON:'El motivo no es válido.',INVALID_SUCCESSOR_EMAIL:'El correo del sucesor no es válido.',BATCH_OVER_100:'El archivo supera las 100 personas permitidas por lote.',PERSON_NOT_FOUND_OR_AMBIGUOUS:'No se encontró una única persona activa con ese correo en esta empresa.',SUCCESSOR_NOT_FOUND_OR_AMBIGUOUS:'No se encontró un único sucesor activo con ese correo en esta empresa.',PROTECTED_TARGET:'No se puede dar de baja al responsable de la empresa ni a la persona que confirma.',SUCCESSOR_REQUIRED:'La persona tiene reportes activos y necesita un sucesor.',INVALID_SUCCESSOR:'El sucesor no es elegible.',TARGET_UNAVAILABLE:'La persona ya no está activa en esta empresa.',DUPLICATE_TARGET:'La persona aparece más de una vez.',ATTENDANCE_SESSION_OPEN:'La persona tiene una jornada abierta. RR. HH. debe revisarla y cerrarla antes de la baja.'};

export default function BulkDepartures({org,members,successors}:{org:string;members:Person[];successors:Person[]}){
 const router=useRouter();
 const [selected,setSelected]=useState<string[]>([]),[reason,setReason]=useState('left_company'),[successor,setSuccessor]=useState(''),[preview,setPreview]=useState<Preview|null>(null),[imported,setImported]=useState<Row[]|null>(null),[importedNames,setImportedNames]=useState<Record<string,string>>({}),[file,setFile]=useState<File|null>(null),[issues,setIssues]=useState<Issue[]>([]),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[message,setMessage]=useState('');
 const [history,setHistory]=useState<Receipt[]>([]),[historyPage,setHistoryPage]=useState(1),[historyTotal,setHistoryTotal]=useState(0),[historyError,setHistoryError]=useState('');
 const requestId=useRef(''),url=`/api/teams/${org}/bulk-departures`;
 const loadHistory=useCallback(async(page:number)=>{
  const response=await fetch(`${url}?history=1&page=${page}`,{cache:'no-store'});
  if(!response.ok)throw Error('HISTORY_UNAVAILABLE');
  const data=await response.json();setHistory(data.receipts);setHistoryPage(data.page);setHistoryTotal(data.total);setHistoryError('');
 },[url]);
 useEffect(()=>{loadHistory(1).catch(()=>setHistoryError('No se pudo cargar el historial.'))},[loadHistory]);
 const clear=()=>{setPreview(null);requestId.current='';setMessage('');setIssues([]);};
 const rows=():Row[]=>imported??selected.map(target_id=>({target_id,successor_id:successor||null,reason}));
 function downloadErrors(){
  const csv='\uFEFFfila;error;explicación\r\n'+issues.map(x=>`${x.row??''};${x.code};${issueLabels[x.code]??'Revisa esta fila.'}`).join('\r\n');
  const href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=href;a.download='errores-bajas-masivas.csv';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
 }
 async function importFile(){
  if(!file)return;
  setBusy(true);clear();setImported(null);setImportedNames({});
  try{
   const form=new FormData();form.set('action','import_preview');form.set('file',file);
   const response=await fetch(url,{method:'POST',body:form,cache:'no-store'}),body=await response.json();
   if(!response.ok){setIssues(body.issues??[]);setMessage(body.issues?.length?`${body.issues.length} errores por fila. Corrige el archivo antes de confirmar.`:body.error||'No se pudo leer el archivo.');return;}
   setImported(body.selection);setImportedNames(Object.fromEntries(body.names.map((n:{id:string;name:string})=>[n.id,n.name])));setPreview({capacity:body.capacity,rows:body.rows});setSelected([]);
  }catch{setMessage('No se pudo revisar el archivo.');}finally{setBusy(false);}
 }
 async function send(action:'preview'|'commit'){
  setBusy(true);setMessage('');
  try{
   const form=new FormData();form.set('action',action);form.set('rows',JSON.stringify(rows()));
   if(action==='commit'&&preview){requestId.current||=crypto.randomUUID();form.set('request_id',requestId.current);form.set('confirm','1');form.set('expected_used',String(preview.capacity.usedBefore));form.set('approved_rows',JSON.stringify(preview.rows));}
   const response=await fetch(url,{method:'POST',body:form,cache:'no-store'}),body=await response.json();
   if(action==='preview'){
    if(!response.ok){setPreview(null);setMessage(body.issues?.map((x:Issue)=>`Fila ${x.row??'general'}: ${issueLabels[x.code]??x.code}`).join('; ')||body.error||'No se pudo revisar.');return;}
    setPreview(body);return;
   }
   if(body.status==='COMPLETED'){setMessage(`${body.rows.length} bajas confirmadas. Cupos en uso: ${body.usedBefore} → ${body.usedAfter}.`);setPreview(null);setSelected([]);setImported(null);requestId.current='';router.refresh();loadHistory(1).catch(()=>setHistoryError('No se pudo actualizar el historial.'));return;}
   if(body.status==='UNKNOWN'){
    const receipt=await fetch(`${url}?request_id=${requestId.current}`,{cache:'no-store'});
    if(receipt.ok){const saved=await receipt.json();setMessage(`${saved.rows.length} bajas confirmadas. Cupos en uso: ${saved.used_before} → ${saved.used_after}.`);setPreview(null);setSelected([]);setImported(null);requestId.current='';router.refresh();loadHistory(1).catch(()=>setHistoryError('No se pudo actualizar el historial.'));return;}
    setUncertain(true);setMessage('El resultado aún no es claro. Conserva esta pantalla y solicita revisar el recibo antes de intentarlo de nuevo. Solicitud: '+requestId.current);return;
   }
   setPreview(null);setMessage(issueLabels[body.reason]||body.reason||body.error||'La empresa cambió. Revisa de nuevo antes de confirmar.');
  }catch{
   if(action==='commit'&&requestId.current){
    try{const receipt=await fetch(`${url}?request_id=${requestId.current}`,{cache:'no-store'});if(receipt.ok){const saved=await receipt.json();setMessage(`${saved.rows.length} bajas confirmadas. Cupos en uso: ${saved.used_before} → ${saved.used_after}.`);setPreview(null);setSelected([]);setImported(null);requestId.current='';router.refresh();loadHistory(1).catch(()=>setHistoryError('No se pudo actualizar el historial.'));return;}}catch{}
    setUncertain(true);setMessage('No se pudo confirmar el resultado. Solicita revisar el recibo de la solicitud '+requestId.current+' antes de intentarlo de nuevo.');
   }else setMessage('No se pudo revisar el lote.');
  }finally{setBusy(false);}
 }
 return <LocalizedClient><section className="card"><h2>Baja masiva</h2><p>Selecciona hasta 50 personas de esta página o importa hasta 100 mediante Excel/CSV. La revisión comprueba la jerarquía y los cupos actuales. La baja se confirma en una sola transacción.</p>
  <div className="card"><h3>Importar bajas por archivo</h3><p>Columnas: correo; motivo; sucesor_correo. Motivos: dejó la empresa, cambio de función u otro. El sucesor es opcional si nadie permanece a cargo de la persona.</p><a download="plantilla-bajas-masivas.csv" href="data:text/csv;charset=utf-8,%EF%BB%BFcorreo%3Bmotivo%3Bsucesor_correo%0A">Descargar plantilla CSV</a><FileDrop label="Archivo de bajas Excel o CSV" accept={['.xlsx','.csv']} maxBytes={6*1024*1024} isDisabled={busy||uncertain} files={file?[{id:'departure-file',name:file.name}]:[]} onFiles={files=>{setFile(files[0]??null);setImported(null);setImportedNames({});clear();}} onRemove={()=>{setFile(null);setImported(null);setImportedNames({});clear();}} /><p><Button variant="secondary" disabled={busy||uncertain||!file} onClick={importFile}>Revisar archivo</Button></p>{imported&&<p>{imported.length} personas del archivo listas para revisar. <Button variant="secondary" disabled={busy||uncertain} onClick={()=>{setFile(null);setImported(null);setImportedNames({});clear();}}>Limpiar archivo</Button></p>}</div>
  <fieldset disabled={busy||uncertain||Boolean(imported)}><legend>Personas de esta página</legend>{members.map(m=><Checkbox key={m.user_id} isSelected={selected.includes(m.user_id)} onChange={e=>{setSelected(current=>e?[...current,m.user_id]:current.filter(id=>id!==m.user_id));clear();}}><span translate="no">{m.display_name}</span></Checkbox>)}</fieldset>
  <Select label="Motivo" isDisabled={uncertain||Boolean(imported)} value={String(reason)} onChange={e=>{setReason(e);clear();}} options={[{ id: String("left_company"), label: "Dejó la empresa" }, { id: String("role_change"), label: "Cambio de función" }, { id: String("other"), label: "Otro motivo" }]} />
  <label>Sucesor de reportes directos <select disabled={uncertain||Boolean(imported)} value={successor} onChange={e=>{setSuccessor(e.target.value);clear();}}><option value="">Sin sucesor</option>{successors.filter(s=>!selected.includes(s.user_id)).map(s=><option key={s.user_id} value={s.user_id}>{s.display_name}</option>)}</select></label>
  <p><Button variant="secondary" disabled={busy||uncertain||!rows().length} onClick={()=>send('preview')}>Revisar bajas ({rows().length})</Button></p>
  {preview&&<div className="card"><h3>Confirmación del lote</h3><p>{preview.rows.length} personas · Cupos en uso: {preview.capacity.usedBefore} → {preview.capacity.usedAfter}</p><ul>{preview.rows.map(r=><li key={r.target_id} translate="no">{importedNames[r.target_id]??members.find(m=>m.user_id===r.target_id)?.display_name??r.target_id}</li>)}</ul><p>Se retirará el acceso de estas personas y se conservará su historial personal. Confirma solo después de revisar los nombres.</p><Button disabled={busy||uncertain} onClick={()=>send('commit')}>Confirmar bajas masivas</Button></div>}
  {issues.length>0&&<div role="alert"><p>Errores por fila: {issues.length}</p><ul>{issues.slice(0,30).map((issue,index)=><li key={index}>Fila {issue.row??'general'}: {issueLabels[issue.code]??issue.code}</li>)}</ul>{issues.length>30&&<p>Se muestran las primeras 30 filas. Descarga el reporte completo.</p>}<Button variant="secondary" onClick={downloadErrors}>Descargar errores CSV</Button></div>}
  {message&&<p role="status">{message}</p>}
  <div className="card"><h3>Historial de bajas masivas</h3><p>{historyTotal} lotes · Página {historyPage} de {Math.max(1,Math.ceil(historyTotal/50))}</p><Button variant="secondary" onClick={()=>loadHistory(historyPage).catch(()=>setHistoryError('No se pudo cargar el historial.'))}>Actualizar historial</Button>{historyError&&<p role="alert">{historyError}</p>}{history.length?<ul>{history.map(r=><li key={r.requestId}>{new Date(r.createdAt).toLocaleString('es-MX')} · {r.count} personas · Cupos {r.usedBefore??'—'} → {r.usedAfter??'—'} · <a href={`${url}?request_id=${r.requestId}&format=csv`}>Descargar resultado CSV</a></li>)}</ul>:<p>Sin lotes registrados en esta página.</p>}<nav aria-label="Páginas del historial de bajas"><Button variant="secondary" disabled={historyPage<=1} onClick={()=>loadHistory(historyPage-1).catch(()=>setHistoryError('No se pudo cargar el historial.'))}>Anterior</Button> <Button variant="secondary" disabled={historyPage*50>=historyTotal} onClick={()=>loadHistory(historyPage+1).catch(()=>setHistoryError('No se pudo cargar el historial.'))}>Siguiente</Button></nav></div>
 </section></LocalizedClient>;
}

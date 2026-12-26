'use client';
import styles from './import-flow.module.css';
import LocalizedContent from '../localization/client';
import {useState} from 'react';
import {IMPORT_ISSUE_LABELS,type ImportPreview} from '../../../lib/team-import';
import { Button, FileDrop } from "../../ui";
type StagedImportPreview=ImportPreview&{totalValid:number;totalIssues:number;totalSkipped:number;totalChunks:number;chunkHashes:string[]};
const ERRORS:Record<string,string>={TOO_LARGE:'El archivo supera 6 MB o tiene demasiadas filas.',NOT_XLSX:'No pudimos leer el archivo. Usa .xlsx o .csv.',ENCRYPTED:'El archivo está protegido con contraseña.',UNSUPPORTED_COMPRESSION:'Guarda el archivo de nuevo desde Excel como .xlsx.',TOO_MANY_ROWS:'Máximo 5000 personas por archivo.',TOO_MANY_COLUMNS:'El archivo tiene más de 20 columnas. Elimina las columnas adicionales.',CELL_TOO_LONG:'Una celda supera 300 caracteres. Corrígela antes de importar.',MISSING_FILE:'Elige un archivo.',SEAT_LIMIT:'No hay asientos suficientes.',RATE_LIMITED:'Demasiados intentos. Espera unos minutos.',NOT_READY:'Corrige los errores antes de importar.',PREVIEW_CHANGED:'El archivo o los registros de la empresa cambiaron. Revisa el archivo otra vez antes de continuar.',STAGING_UNCONFIRMED:'No se confirmó el resultado de este lote. Reintenta con el mismo archivo; los lotes confirmados no se duplican.',DUPLICATE_PENDING:'Una persona de este lote ya está pendiente en otra importación. Revisa la lista.'};
const SKIPPED={already_member:'ya es miembro',already_invited:'ya tiene invitación vigente',duplicate_in_file:'repetido en el archivo',former_member:'trabajó antes aquí: usa Recontratación'} as const;
/** ENT-IMPORT-01: preview, then commit the same file. The server re-validates both times. */
export default function TeamImport({org}:{org:string}){
 const [file,setFile]=useState<File|null>(null),[preview,setPreview]=useState<StagedImportPreview|null>(null),[ready,setReady]=useState(false);
 const [requestId,setRequestId]=useState('');
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[completed,setCompleted]=useState(0);
 async function send(action:'preview'|'errors'){
  if(!file)return;setBusy(true);setMessage('');
  const body=new FormData();body.set('file',file);body.set('action',action);body.set('request_id',requestId);
  try{
   const response=await fetch(`/api/teams/${org}/import`,{method:'POST',body});
   if(action==='errors'&&response.ok){setBusy(false);const url=URL.createObjectURL(await response.blob()),link=document.createElement('a');link.href=url;link.download='errores-importacion.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;}
   const data=await response.json();
   if(data.preview){setPreview(data.preview);setReady(Boolean(data.ready));setCompleted(0);}
   if(data.error)setMessage(ERRORS[data.error]??'No se pudo completar la importación. Revisa los datos e inténtalo de nuevo.');
  }catch{setMessage('No se pudo conectar. Inténtalo de nuevo.');}
  setBusy(false);
 }
 async function commit(){
  if(!file||!preview||!ready)return;
  setBusy(true);setMessage('');setCompleted(0);
  let staged=0;
  try{
   for(let index=0;index<preview.totalChunks;index++){
    const body=new FormData();body.set('file',file);body.set('action','commit');body.set('request_id',requestId);
    body.set('chunk_index',String(index));body.set('chunk_hash',preview.chunkHashes[index]);
    const response=await fetch(`/api/teams/${org}/import`,{method:'POST',body});
    const data=await response.json();
    if(!response.ok)throw new Error(`${ERRORS[data.error]??'No se pudo guardar el lote.'} Lote ${index+1} de ${preview.totalChunks}; vuelve a pulsar Guardar para reanudar sin duplicar.`);
    staged+=Number(data.staged??0);setCompleted(index+1);
   }
   setPreview(null);setReady(false);
   setMessage(`Filas guardadas como pendientes: ${staged}. No se envió ningún correo. Actualiza la lista de invitaciones pendientes.`);
  }catch(error){setMessage(error instanceof Error?error.message:'No se pudo conectar. Vuelve a pulsar Guardar para reanudar con el mismo archivo.');}
  finally{setBusy(false);}
 }
 return <LocalizedContent><section className={`card ${styles.panel}`}>
  <h2>Subir archivo</h2>
  <p><a className="btn secondary" href={`/api/teams/${org}/import/template`}>Descargar plantilla</a></p>
  <FileDrop label="Archivo de Excel (.xlsx) o CSV" accept={['.xlsx','.csv']} maxBytes={6*1024*1024} files={file?[{id:'import',name:file.name}]:[]} onRemove={()=>{setFile(null);setRequestId('');setPreview(null);setReady(false);setCompleted(0);setMessage('');}} onFiles={files=>{setFile(files[0]??null);setRequestId(crypto.randomUUID());setPreview(null);setReady(false);setCompleted(0);setMessage('');}} />
  <Button disabled={!file||busy} onClick={()=>send('preview')}>Revisar archivo</Button>
  {message&&<p role="status">{message}</p>}
  {preview&&<div className={styles.preview}>
   <p>Personas por invitar: <strong>{preview.totalValid}</strong>. Asientos disponibles: <strong>{preview.capacity.available}</strong>.{!preview.capacity.ok&&' Los asientos se comprobarán al aprobar el envío.'}</p>
   {preview.totalIssues>0&&<><h3>Errores por corregir: {preview.totalIssues}</h3><p>Se muestran los primeros {preview.issues.length}; descarga el reporte para verlos todos.</p><ul>{preview.issues.map((i,n)=><li key={n}>Fila {i.row}: {IMPORT_ISSUE_LABELS[i.code]??i.code}</li>)}</ul></>}
   {preview.totalSkipped>0&&<><h3>Se omitirán: {preview.totalSkipped}</h3><p>Se muestran los primeros {preview.skipped.length}; descarga el reporte para verlos todos.</p><ul>{preview.skipped.map(s=><li key={s.row}>Fila {s.row}: <span translate="no">{s.email}</span> ({SKIPPED[s.reason]})</li>)}</ul></>}
   {preview.rows.length>0&&<><p>Vista previa de las primeras {preview.rows.length} filas válidas; el total se procesará por lotes de hasta 500.</p><div className="vivo-table-scroll"><table><thead><tr><th>Fila</th><th>Correo</th><th>Rol</th><th>Puesto</th><th>Equipo</th><th>Jefe directo</th><th>No. de empleado</th><th>Sucursal</th><th>Departamento</th></tr></thead><tbody>{preview.rows.map(r=><tr key={r.row}><td>{r.row}</td><td translate="no">{r.email}</td><td>{r.role}</td><td translate="no">{r.job_title??'—'}</td><td translate="no">{r.team??'—'}</td><td translate="no">{r.reports_to_email??'—'}</td><td translate="no">{r.employee_number??'—'}</td><td translate="no">{r.branch_code??'—'}</td><td translate="no">{r.department??'—'}</td></tr>)}</tbody></table></div></>}
   <Button variant="secondary" disabled={busy} onClick={()=>send('errors')}>Descargar errores en Excel</Button>
   <Button disabled={!ready||busy} onClick={commit}>Guardar filas válidas como pendientes ({preview.totalValid})</Button>
   {busy&&<p role="status">Lotes guardados: {completed} de {preview.totalChunks}. <progress value={completed} max={preview.totalChunks}/></p>}
   <p className="muted">Se guardan solo las filas válidas; los errores y duplicados se omiten. Guardar no envía correos, reserva asientos ni concede acceso.</p>
  </div>}
 </section></LocalizedContent>;
}

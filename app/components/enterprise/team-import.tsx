'use client';
import {useState} from 'react';
import {IMPORT_ISSUE_LABELS,type ImportPreview} from '../../../lib/team-import';
const ERRORS:Record<string,string>={TOO_LARGE:'El archivo supera 2 MB o tiene demasiadas filas.',NOT_XLSX:'No pudimos leer el archivo. Usa .xlsx o .csv.',ENCRYPTED:'El archivo está protegido con contraseña.',UNSUPPORTED_COMPRESSION:'Guarda el archivo de nuevo desde Excel como .xlsx.',TOO_MANY_ROWS:'Máximo 500 personas por archivo.',MISSING_FILE:'Elige un archivo.',SEAT_LIMIT:'No hay asientos suficientes.',RATE_LIMITED:'Demasiados intentos. Espera unos minutos.',NOT_READY:'Corrige los errores antes de importar.'};
const SKIPPED={already_member:'ya es miembro',already_invited:'ya tiene invitación vigente',duplicate_in_file:'repetido en el archivo'} as const;
/** ENT-IMPORT-01: preview, then commit the same file. The server re-validates both times. */
export default function TeamImport({org}:{org:string}){
 const [file,setFile]=useState<File|null>(null),[preview,setPreview]=useState<ImportPreview|null>(null),[ready,setReady]=useState(false);
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function send(action:'preview'|'commit'){
  if(!file)return;setBusy(true);setMessage('');
  const body=new FormData();body.set('file',file);body.set('action',action);
  try{
   const response=await fetch(`/api/teams/${org}/import`,{method:'POST',body}),data=await response.json();
   if(data.preview){setPreview(data.preview);setReady(Boolean(data.ready));}
   if(data.error)setMessage(ERRORS[data.error]??'No se pudo completar la importación. Revisa los datos e inténtalo de nuevo.');
   else if(action==='commit'){setPreview(null);setReady(false);setMessage(`Se crearon ${data.created} invitaciones. Correos enviados: ${data.queued}. Pendientes de envío: ${data.prepared} (puedes reenviarlas desde Invitar).`);}
  }catch{setMessage('No se pudo conectar. Inténtalo de nuevo.');}
  setBusy(false);
 }
 return <section className="card">
  <h2>Subir archivo</h2>
  <p><a className="btn secondary" href={`/api/teams/${org}/import/template`}>Descargar plantilla</a></p>
  <label>Archivo de Excel (.xlsx) o CSV<input type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={e=>{setFile(e.target.files?.[0]??null);setPreview(null);setReady(false);setMessage('');}}/></label>
  <button className="btn" type="button" disabled={!file||busy} onClick={()=>send('preview')}>Revisar archivo</button>
  {message&&<p role="status">{message}</p>}
  {preview&&<div>
   <p>Personas por invitar: <strong>{preview.rows.length}</strong>. Asientos disponibles: <strong>{preview.capacity.available}</strong>.{!preview.capacity.ok&&' No alcanzan los asientos: libera asientos o amplía el contrato.'}</p>
   {preview.issues.length>0&&<><h3>Errores por corregir</h3><ul>{preview.issues.map((i,n)=><li key={n}>Fila {i.row}: {IMPORT_ISSUE_LABELS[i.code]??i.code}</li>)}</ul></>}
   {preview.skipped.length>0&&<><h3>Se omitirán</h3><ul>{preview.skipped.map(s=><li key={s.row}>Fila {s.row}: <span translate="no">{s.email}</span> ({SKIPPED[s.reason]})</li>)}</ul></>}
   {preview.rows.length>0&&<div className="vivo-table-scroll"><table><thead><tr><th>Fila</th><th>Correo</th><th>Rol</th><th>Puesto</th><th>Equipo</th><th>Jefe directo</th></tr></thead><tbody>{preview.rows.map(r=><tr key={r.row}><td>{r.row}</td><td translate="no">{r.email}</td><td>{r.role}</td><td translate="no">{r.job_title??'—'}</td><td translate="no">{r.team??'—'}</td><td translate="no">{r.reports_to_email??'—'}</td></tr>)}</tbody></table></div>}
   <button className="btn" type="button" disabled={!ready||busy} onClick={()=>send('commit')}>Crear {preview.rows.length} invitaciones</button>
   <p className="muted">Se crean todas o ninguna. Cada invitación reserva un asiento durante 7 días.</p>
  </div>}
 </section>;
}

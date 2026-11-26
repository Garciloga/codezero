'use client';
import LocalizedContent from '../localization/client';
import {useState,useEffect,useCallback} from 'react';
import styles from './import-flow.module.css';
type Row={id:string;email:string;display_name:string|null;state:string;version:number;attempts:number;last_error:string|null};
const states:Record<string,string>={pending:'Pendiente de invitación',queued:'En cola',sending:'Enviando',sent:'Aceptada por el proveedor',failed:'Pendiente de reintento',cancelled:'Cancelada',attention:'Requiere revisión',accepted:'Invitación aceptada / Activo',expired:'Invitación vencida'};
export default function ImportStaging({org}:{org:string}){
 const [rows,setRows]=useState<Row[]>([]),[page,setPage]=useState(0),[total,setTotal]=useState(0),[selected,setSelected]=useState<string[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false),[allIds,setAllIds]=useState<string[]>([]);
 const url=`/api/teams/${org}/import/staging`;
 const refresh=useCallback(async()=>{const response=await fetch(url+'?page='+page,{cache:'no-store'});if(!response.ok)throw Error('LOAD');const data=await response.json();setRows(data.rows);setTotal(data.total);setAllIds(data.queueableIds);setSelected([]);setConfirm(false)},[url,page]);
 useEffect(()=>{refresh().catch(()=>setMessage('No se pudo cargar la lista.'))},[refresh]);
 async function submit(form:FormData){setBusy(true);setMessage('');try{const response=await fetch(url,{method:'POST',body:form}),result=await response.json();if(!response.ok)setMessage(result.error==='SEAT_LIMIT'?'No hay asientos suficientes. La selección quedó sin enviar.':'No se pudo guardar. Actualiza la lista y revisa permisos y datos.');else{setMessage('Cambio guardado. El envío aprobado se procesará con límites y reintentos.');await refresh()}}catch{setMessage('No se pudo conectar. Actualiza antes de reintentar.')}finally{setBusy(false)}}
 const available=rows.filter(r=>['pending','failed'].includes(r.state)).map(r=>r.id);
 return <LocalizedContent><section className={`card ${styles.panel}`}><h2>Invitaciones pendientes</h2><p>Importar no envía correos ni reserva asientos. Elige las personas y confirma el envío. La aceptación del proveedor no acredita recepción ni activa una cuenta.</p>
 <button type="button" className="btn secondary" disabled={busy} onClick={()=>refresh().catch(()=>setMessage('No se pudo cargar la lista.'))}>Actualizar lista</button>
 {message&&<p role="status">{message}</p>}
 <button type="button" className="btn secondary" disabled={busy||!allIds.length} onClick={()=>{setSelected(allIds);setConfirm(false)}}>Seleccionar todas las pendientes (hasta 500)</button>
 <label><input type="checkbox" checked={available.length>0&&available.every(id=>selected.includes(id))} onChange={e=>{setSelected(e.target.checked?available:[]);setConfirm(false)}}/>Seleccionar todas las pendientes de esta página</label>
 <ul className={styles.stageList}>{rows.map(row=><li key={row.id} className={`card ${styles.stageRow}`}>
 <label><input type="checkbox" disabled={!available.includes(row.id)||busy} checked={selected.includes(row.id)} onChange={e=>{setSelected(s=>e.target.checked?[...s,row.id]:s.filter(id=>id!==row.id));setConfirm(false)}}/><span translate="no">{row.display_name??row.email}</span></label>
 <p><span translate="no">{row.email}</span> · {states[row.state]??row.state} · Intentos: {row.attempts}</p>
 {row.state==='pending'&&<form onSubmit={e=>{e.preventDefault();submit(new FormData(e.currentTarget))}}><input type="hidden" name="action" value="edit"/><input type="hidden" name="row_id" value={row.id}/><input type="hidden" name="version" value={row.version}/><label>Nombre<input name="display_name" defaultValue={row.display_name??''} maxLength={120}/></label><label>Correo<input type="email" name="email" defaultValue={row.email} maxLength={200} required/></label><button className="btn secondary" disabled={busy}>Guardar corrección</button></form>}
 {['pending','queued','failed','attention'].includes(row.state)&&<form onSubmit={e=>{e.preventDefault();submit(new FormData(e.currentTarget))}}><input type="hidden" name="action" value="cancel"/><input type="hidden" name="row_id" value={row.id}/><input type="hidden" name="version" value={row.version}/><button className="btn secondary" disabled={busy}>Cancelar pendiente</button></form>}
 </li>)}</ul>
 {!rows.length&&<p className="gds-empty-inline">No hay filas en esta página.</p>}
 <p>Página {page+1} · {total} registros</p><button type="button" className="btn secondary" disabled={page===0||busy} onClick={()=>setPage(p=>p-1)}>Anterior</button> <button type="button" className="btn secondary" disabled={(page+1)*50>=total||busy} onClick={()=>setPage(p=>p+1)}>Siguiente</button>
 <form onSubmit={e=>{e.preventDefault();const data=new FormData();data.set('action','queue');data.set('confirm','1');selected.forEach(id=>data.append('row_id',id));submit(data)}}><p>Destinatarios seleccionados: {selected.length}. Se comprobarán los cupos al confirmar.</p><label><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)} required/>Confirmo el envío a estas personas y la reserva de sus asientos.</label><button className="btn" disabled={busy||!confirm||!selected.length}>Enviar invitaciones seleccionadas</button></form>
 </section></LocalizedContent>;
}

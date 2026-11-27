'use client';
import {useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
import {Button} from '../../../ui';

type Person={user_id:string;display_name:string;role:string};
type Row={target_id:string;successor_id:string|null;reason:string;expected_activated_at?:string|null};
type Preview={capacity:{usedBefore:number;usedAfter:number;seatLimit:number};rows:Row[]};

export default function BulkDepartures({org,members,successors}:{org:string;members:Person[];successors:Person[]}){
 const router=useRouter();
 const [selected,setSelected]=useState<string[]>([]),[reason,setReason]=useState('left_company'),[successor,setSuccessor]=useState(''),[preview,setPreview]=useState<Preview|null>(null),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[message,setMessage]=useState('');
 const requestId=useRef(''),url=`/api/teams/${org}/bulk-departures`;
 const clear=()=>{setPreview(null);requestId.current='';setMessage('');};
 const rows=():Row[]=>selected.map(target_id=>({target_id,successor_id:successor||null,reason}));
 async function send(action:'preview'|'commit'){
  setBusy(true);setMessage('');
  try{
   const form=new FormData();form.set('action',action);form.set('rows',JSON.stringify(rows()));
   if(action==='commit'&&preview){requestId.current||=crypto.randomUUID();form.set('request_id',requestId.current);form.set('confirm','1');form.set('expected_used',String(preview.capacity.usedBefore));form.set('approved_rows',JSON.stringify(preview.rows));}
   const response=await fetch(url,{method:'POST',body:form,cache:'no-store'}),body=await response.json();
   if(action==='preview'){
    if(!response.ok){setPreview(null);setMessage(body.issues?.map((x:{row:number|null;code:string})=>`Fila ${x.row??'general'}: ${x.code}`).join('; ')||body.error||'No se pudo revisar.');return;}
    setPreview(body);return;
   }
   if(body.status==='COMPLETED'){setMessage(`${body.rows.length} bajas confirmadas. Cupos en uso: ${body.usedBefore} → ${body.usedAfter}.`);setPreview(null);setSelected([]);requestId.current='';router.refresh();return;}
   if(body.status==='UNKNOWN'){
    const receipt=await fetch(`${url}?request_id=${requestId.current}`,{cache:'no-store'});
    if(receipt.ok){const saved=await receipt.json();setMessage(`${saved.rows.length} bajas confirmadas. Cupos en uso: ${saved.used_before} → ${saved.used_after}.`);setPreview(null);setSelected([]);requestId.current='';router.refresh();return;}
    setUncertain(true);setMessage('El resultado aún no es claro. Conserva esta pantalla y solicita revisar el recibo antes de intentarlo de nuevo. Solicitud: '+requestId.current);return;
   }
   setPreview(null);setMessage(body.reason||body.error||'La empresa cambió. Revisa de nuevo antes de confirmar.');
  }catch{
   if(action==='commit'&&requestId.current){
    try{const receipt=await fetch(`${url}?request_id=${requestId.current}`,{cache:'no-store'});if(receipt.ok){const saved=await receipt.json();setMessage(`${saved.rows.length} bajas confirmadas. Cupos en uso: ${saved.used_before} → ${saved.used_after}.`);setPreview(null);setSelected([]);requestId.current='';router.refresh();return;}}catch{}
    setUncertain(true);setMessage('No se pudo confirmar el resultado. Solicita revisar el recibo de la solicitud '+requestId.current+' antes de intentarlo de nuevo.');
   }else setMessage('No se pudo revisar el lote.');
  }finally{setBusy(false);}
 }
 return <section className="card"><h2>Baja masiva de esta página</h2><p>Selecciona hasta 50 personas. La revisión comprueba las 100 filas permitidas por lote, toda la jerarquía y los cupos actuales. La baja se confirma en una sola transacción.</p>
  <fieldset disabled={busy||uncertain}><legend>Personas</legend>{members.map(m=><label key={m.user_id} style={{display:'block'}}><input type="checkbox" checked={selected.includes(m.user_id)} onChange={e=>{setSelected(current=>e.target.checked?[...current,m.user_id]:current.filter(id=>id!==m.user_id));clear();}}/> <span translate="no">{m.display_name}</span></label>)}</fieldset>
  <label>Motivo <select disabled={uncertain} value={reason} onChange={e=>{setReason(e.target.value);clear();}}><option value="left_company">Dejó la empresa</option><option value="role_change">Cambio de función</option><option value="other">Otro motivo</option></select></label>
  <label>Sucesor de reportes directos <select disabled={uncertain} value={successor} onChange={e=>{setSuccessor(e.target.value);clear();}}><option value="">Sin sucesor</option>{successors.filter(s=>!selected.includes(s.user_id)).map(s=><option key={s.user_id} value={s.user_id}>{s.display_name}</option>)}</select></label>
  <p><Button variant="secondary" disabled={busy||uncertain||!selected.length} onClick={()=>send('preview')}>Revisar {selected.length} bajas</Button></p>
  {preview&&<div className="card"><h3>Confirmación del lote</h3><p>{preview.rows.length} personas · Cupos en uso: {preview.capacity.usedBefore} → {preview.capacity.usedAfter}</p><ul>{preview.rows.map(r=><li key={r.target_id} translate="no">{members.find(m=>m.user_id===r.target_id)?.display_name??r.target_id}</li>)}</ul><p>Se retirará el acceso de estas personas y se conservará su historial personal. Confirma solo después de revisar los nombres.</p><Button disabled={busy||uncertain} onClick={()=>send('commit')}>Confirmar bajas masivas</Button></div>}
  {message&&<p role="status">{message}</p>}
 </section>;
}

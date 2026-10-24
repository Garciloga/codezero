'use client';
import {useCallback,useEffect,useState} from 'react';

type Pkg={id:string;title:string;summary:string;content:{body?:string;high_integrity?:boolean};expires_at:string};
type Op={op_id:string;item_id:string;status:'completed';score:null;answers:Record<string,never>;recorded_at:string};
const KEY=(org:string)=>`garciloga-eco-offline:${org}`;
function read(org:string):{packages:Pkg[];queue:Op[];synced_at:string|null}{
 try{const v=JSON.parse(localStorage.getItem(KEY(org))??'null');if(v&&Array.isArray(v.packages)&&Array.isArray(v.queue))return v;}catch{}
 return {packages:[],queue:[],synced_at:null};
}
function write(org:string,v:ReturnType<typeof read>){try{localStorage.setItem(KEY(org),JSON.stringify(v));}catch{}}

/**
 * Web: copia local en este navegador (no cifrada; no descargues en equipos compartidos).
 * Las copias vencidas o revocadas se borran en cada sincronización. La cola usa op_id para no duplicar avance.
 */
export default function OfflinePanel({org}:{org:string}){
 const [state,setState]=useState<ReturnType<typeof read>>({packages:[],queue:[],synced_at:null});
 const [online,setOnline]=useState(true);const [msg,setMsg]=useState('');const [open,setOpen]=useState<string|null>(null);
 useEffect(()=>{setState(read(org));setOnline(navigator.onLine);const on=()=>setOnline(true),off=()=>setOnline(false);
  addEventListener('online',on);addEventListener('offline',off);return()=>{removeEventListener('online',on);removeEventListener('offline',off);};},[org]);
 const save=(v:ReturnType<typeof read>)=>{setState(v);write(org,v);};
 const sync=useCallback(async()=>{
  setMsg('Sincronizando…');const cur=read(org);
  try{
   let sent=0;
   if(cur.queue.length){const r=await fetch('/api/teams/eco/sync',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({organization_id:org,ops:cur.queue})});
    if(!r.ok)throw Error();const j=await r.json();sent=j.applied;cur.queue=[];}
   const g=await fetch('/api/teams/eco/sync?organization_id='+org,{cache:'no-store'});if(!g.ok)throw Error();
   const j=await g.json();const now=Date.now();
   save({packages:(j.packages as Pkg[]).filter(p=>Date.parse(p.expires_at)>now),queue:cur.queue,synced_at:j.server_time});
   setMsg(`Sincronizado. ${sent?sent+' avances enviados. ':''}${j.remove.length?j.remove.length+' copias caducadas o revocadas eliminadas.':''}`);
  }catch{setMsg('No se pudo sincronizar. Tus avances siguen en cola en este dispositivo.');}
 },[org]);
 const complete=(id:string)=>{const cur=read(org);if(cur.queue.some(q=>q.item_id===id))return;
  cur.queue.push({op_id:crypto.randomUUID(),item_id:id,status:'completed',score:null,answers:{},recorded_at:new Date().toISOString()});save(cur);setMsg('Avance guardado en cola. Se enviará al sincronizar.');};
 const now=Date.now(),valid=state.packages.filter(p=>Date.parse(p.expires_at)>now);
 return <div className="eco-offline-panel">
  <p role="status" aria-live="polite"><span className="pill" data-online={online}>{online?'En línea':'Sin conexión'}</span> {valid.length} en este dispositivo · {state.queue.length} avances en cola{state.synced_at?` · última sincronización ${new Date(state.synced_at).toLocaleString()}`:''}</p>
  <button className="btn" type="button" onClick={sync} disabled={!online}>Sincronizar y descargar</button>
  {msg&&<p className="muted">{msg}</p>}
  {valid.length>0&&<ul className="eco-list">{valid.map(p=><li key={p.id}><button type="button" className="linkish" aria-expanded={open===p.id} onClick={()=>setOpen(open===p.id?null:p.id)}>{p.title}</button>
   {open===p.id&&<div className="eco-body"><p>{p.summary}</p><p style={{whiteSpace:'pre-wrap'}}>{p.content?.body}</p>
    {p.content?.high_integrity?<p role="note">Contenido de alta integridad: se acredita solo en línea.</p>:<button className="btn secondary" type="button" onClick={()=>complete(p.id)} disabled={state.queue.some(q=>q.item_id===p.id)}>Marcar como completado</button>}</div>}</li>)}</ul>}
 </div>;
}

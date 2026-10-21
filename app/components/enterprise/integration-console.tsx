'use client';
import LocalizedContent from '../localization/client';
import {useCallback,useEffect,useState} from 'react';
import {IntegrationOperatorPanel,type IntegrationOverview} from '../../../lib/integration-engine/operator-panel';

const EVENTS=['member.joined','integration.test'];
const SLUG=/^[a-z0-9_-]{1,40}$/;

export default function IntegrationConsole({org,canManage}:{org:string,canManage:boolean}){
 const base=`/api/company/${org}/integrations/`;
 const [hosts,setHosts]=useState<string[]>([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[secret,setSecret]=useState<{label:string,value:string}|null>(null);
 const post=useCallback(async(operation:string,body:unknown)=>{
  const response=await fetch(base+operation,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error??'FAILED');
  return data;
 },[base]);
 const loadOverview=useCallback(async({status,page,pageSize}:{status:string,page:number,pageSize:number})=>{
  const response=await fetch(`${base}overview?status=${status}&page=${page}&pageSize=${pageSize}`);
  if(!response.ok)throw Error('FAILED');
  return response.json() as Promise<IntegrationOverview>;
 },[base]);
 const retryRun=useCallback((runId:string)=>post('retry',{runId}),[post]);
 const refreshHosts=useCallback(async()=>{const r=await fetch(base+'egress');if(r.ok)setHosts((await r.json()).hosts??[]);},[base]);
 useEffect(()=>{if(canManage)void refreshHosts();},[canManage,refreshHosts]);
 async function run(task:()=>Promise<void>){
  setBusy(true);setStatus('');setSecret(null);
  try{await task();setStatus('Cambios guardados.');}
  catch(error){setStatus('No se pudo completar la acción ('+(error as Error).message+'). Revisa los datos y tus permisos.');}
  finally{setBusy(false);}
 }
 const field=(form:HTMLFormElement,name:string)=>String(new FormData(form).get(name)??'').trim();
 return <LocalizedContent>
  {canManage&&<>
   {secret&&<section className="card" role="alert"><h2>Copia este secreto ahora</h2><p translate="no">{secret.label}</p><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}} translate="no">{secret.value}</pre><p>No se volverá a mostrar. Guárdalo en el gestor de secretos del sistema receptor.</p></section>}
   <p role="status">{status}</p>
   <section className="card"><h2>Destinos aprobados</h2><p>Garciloga solo entrega a dominios HTTPS que tu compañía aprueba aquí. Las direcciones privadas o internas se bloquean siempre.</p>
    <ul>{hosts.map(h=><li key={h}><span translate="no">{h}</span> <button className="btn secondary" disabled={busy} onClick={()=>void run(async()=>{await post('egress',{hostname:h,allowed:false});await refreshHosts();})}>Quitar</button></li>)}</ul>
    <form onSubmit={e=>{e.preventDefault();const f=e.currentTarget;void run(async()=>{await post('egress',{hostname:field(f,'hostname'),allowed:true});await refreshHosts();f.reset();});}}>
     <label>Dominio<input name="hostname" required maxLength={253} placeholder="hooks.example.com"/></label><button className="btn" disabled={busy}>Aprobar dominio</button></form></section>
   <section className="card"><h2>Webhook saliente</h2><p>Cuando ocurra el evento, Garciloga envía un POST firmado con HMAC-SHA256 (encabezado x-garciloga-signature) y reintenta con espera creciente si el destino falla.</p>
    <form onSubmit={e=>{e.preventDefault();const f=e.currentTarget,name=field(f,'name'),endpoint=field(f,'endpoint'),eventType=field(f,'event');
     void run(async()=>{
      if(!SLUG.test(name))throw Error('INVALID_NAME');
      const ref='webhook.'+name;const created=await post('secret',{ref});
      await post('configure',{connectorId:'webhook',secretRef:ref});
      await post('workflow',{workflow:{id:name,tenantId:org,enabled:true,trigger:{eventType},conditions:[],action:{handler:'webhook.deliver',configuration:{endpoint,secretRef:ref}},maxAttempts:5}});
      setSecret({label:ref,value:created.secret});
     });}}>
     <label>Identificador (minúsculas, números, - o _)<input name="name" required maxLength={40} pattern="[a-z0-9_-]+"/></label>
     <label>Cuando ocurra<select name="event">{EVENTS.map(ev=><option key={ev} value={ev}>{ev}</option>)}</select></label>
     <label>URL HTTPS<input name="endpoint" type="url" required pattern="https://.*" placeholder="https://"/></label>
     <button className="btn" disabled={busy}>Crear webhook saliente</button></form></section>
   <section className="card"><h2>Webhook entrante</h2><p>Otro sistema envía eventos firmados a Garciloga y activa los workflows con el mismo tipo de evento.</p>
    <form onSubmit={e=>{e.preventDefault();const f=e.currentTarget,name=field(f,'provider');
     void run(async()=>{
      if(!SLUG.test(name)||!/^[a-z]/.test(name))throw Error('INVALID_NAME');
      const ref='inbound.'+name;const created=await post('secret',{ref});
      await post('configure',{connectorId:'inbound',secretRef:ref});
      setSecret({label:`URL: ${location.origin}/api/integrations/inbound/${org}/${name}`,value:created.secret});
     });}}>
     <label>Identificador del sistema<input name="provider" required maxLength={40} pattern="[a-z][a-z0-9_-]*"/></label>
     <button className="btn" disabled={busy}>Crear webhook entrante</button></form></section>
   <section className="card"><h2>Prueba</h2><button className="btn secondary" disabled={busy} onClick={()=>void run(async()=>{await post('test',{});})}>Enviar evento de prueba</button></section>
  </>}
  <IntegrationOperatorPanel loadOverview={loadOverview} retryRun={canManage?retryRun:undefined}/>
 </LocalizedContent>;
}

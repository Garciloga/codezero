'use client';
import LocalizedClient from "../localization/client";
import {useEffect,useState} from 'react';
import styles from './season-player.module.css';
import { Button } from "../../ui";

type Org={id:string;name:string;enabled:boolean};
export default function TeamShareControls({attemptId}:{attemptId:string}){
 const [organizations,setOrganizations]=useState<Org[]>([]);
 const [available,setAvailable]=useState(false);
 const [busy,setBusy]=useState<string|null>(null);
 const [error,setError]=useState('');
 useEffect(()=>{
  const controller=new AbortController();
  setAvailable(false);setOrganizations([]);setError('');
  fetch('/api/prisma-evolution/team-share?attempt='+encodeURIComponent(attemptId),{
    cache:'no-store',credentials:'same-origin',signal:controller.signal,
  }).then(async r=>{
    if(r.status===404)return null;
    if(!r.ok)throw Error('No se pudo consultar tu configuración de privacidad.');
    return r.json();
  }).then(data=>{
    if(controller.signal.aborted||!data)return;
    if(!Array.isArray(data.organizations))throw Error('Respuesta de privacidad inválida.');
    setAvailable(true);setOrganizations(data.organizations);
  }).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'No disponible');});
  return ()=>controller.abort();
 },[attemptId]);

 async function update(org:Org){
  if(busy)return;
  setBusy(org.id);setError('');
  try{
   const response=await fetch('/api/prisma-evolution/team-share',{
    method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({organizationId:org.id,attemptId,enabled:!org.enabled}),
   });
   if(!response.ok)throw Error('No fue posible actualizar el acceso. Tu selección anterior se conserva.');
   const result=await response.json();
   if(typeof result.enabled!=='boolean')throw Error('No se pudo verificar la actualización.');
   setOrganizations(current=>current.map(row=>row.id===org.id?{...row,enabled:result.enabled}:row));
  }catch(e){setError(e instanceof Error?e.message:'No disponible');}
  finally{setBusy(null);}
 }
 if(!available&&!error)return null;
 return <LocalizedClient><section className={styles.card} aria-label="Compartir recorrido individual">
  <h2 className={styles.title}>Privacidad de mi recorrido</h2>
  <p className={styles.meta}>Tu historial de decisiones es privado. Puedes autorizar a los responsables de una empresa a ver únicamente las decisiones que realmente tomaste y las alternativas sin contenido. No se comparte tu justificación, confianza ni respuestas de otros caminos. Puedes revocarlo cuando quieras.</p>
  {organizations.map(org=><div key={org.id} style={{display:'flex',gap:12,alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',padding:'10px 0'}}>
    <div><strong>{org.name}</strong><p className={styles.meta}>{org.enabled?'Compartido con líderes autorizados':'Solo tú puedes verlo'}</p></div>
    <Button variant="secondary" disabled={!!busy} aria-pressed={org.enabled} onClick={()=>void update(org)}>
      {busy===org.id?'Actualizando…':org.enabled?'Revocar acceso':'Autorizar a la empresa'}
    </Button>
   </div>)}
  {available&&!organizations.length&&<p className={styles.meta}>No hay empresas activas vinculadas a tu perfil.</p>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}
 </section></LocalizedClient>;
}

'use client';
import LocalizedClient from "../../../components/localization/client";
import {useCallback,useEffect,useState} from 'react';
import { Button, Checkbox } from "../../../ui";
type Invitation={company:string;position:string;status:string;policyVersion:string;expiresAt:string;canAccept:boolean;canRevoke:boolean;consentExpiresAt:string|null};
export default function CandidateConsent({token}:{token:string}){
 const [details,setDetails]=useState<Invitation|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[processing,setProcessing]=useState(false),[sharing,setSharing]=useState(false);
 const load=useCallback(async()=>{
  const r=await fetch('/api/talent/on-demand/consentimiento?token='+encodeURIComponent(token),{cache:'no-store'});
  const d=await r.json();if(!r.ok)throw Error(d.code??'UNAVAILABLE');
  setDetails(d as Invitation);
 },[token]);
 useEffect(()=>{void load().catch(()=>setError('Esta invitación no está disponible para tu cuenta verificada.'));},[load]);
 const submit=async(decision:'accept'|'decline'|'revoke')=>{
  if(busy||!details)return;
  setBusy(true);setError('');
  try{
   const r=await fetch('/api/talent/on-demand/consentimiento',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({token,decision,policyVersion:details.policyVersion,processing,sharing})});
   const d=await r.json();if(!r.ok)throw Error(d.code??'UNAVAILABLE');
   await load();
  }catch{setError('No se pudo registrar tu decisión. Revisa tu sesión y el estado del consentimiento.');}
  finally{setBusy(false);}
 };
 return <LocalizedClient><main className="wrap" style={{maxWidth:760,paddingBlock:32}}>
  <section className="card">
   <p className="muted">GARCILOGA TALENT · CONSENTIMIENTO INDIVIDUAL</p>
   <h1>Decide si compartimos tu perfil</h1>
   {error&&<p role="alert">{error}</p>}
   {!details?<p>Validando tu invitación…</p>:<>
    <p><strong>Empresa que solicita el perfil:</strong> {details.company}</p>
    <p><strong>Posición:</strong> {details.position}</p>
    <p><strong>Estado:</strong> {details.status}</p>
    <p>Tu decisión autoriza exclusivamente a Garciloga a compartir con esta empresa un resumen profesional y las evidencias pertinentes de evaluación para este proceso. No autoriza publicidad ni publicar tu perfil en un directorio. Puedes retirar el permiso.</p>
    {details.canAccept&&<div className="grid" style={{gap:12}}>
     <Checkbox isSelected={processing} onChange={e=>setProcessing(e)}>Comprendo cómo Garciloga utilizará mis datos para este proceso.</Checkbox>
     <Checkbox isSelected={sharing} onChange={e=>setSharing(e)}>Autorizo expresamente compartir mi perfil profesional y evaluación con <strong>{details.company}</strong>.</Checkbox>
     <p>Este permiso tendrá una duración máxima de 90 días, salvo revocación previa.</p>
     <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
      <Button disabled={busy||!processing||!sharing} onClick={()=>void submit('accept')}>Autorizar esta presentación</Button>
      <Button variant="secondary" disabled={busy} onClick={()=>void submit('decline')}>Rechazar invitación</Button>
     </div>
    </div>}
    {details.canRevoke&&<div>
     <p>Consentimiento vigente hasta {details.consentExpiresAt?new Date(details.consentExpiresAt).toLocaleDateString('es-MX'):'su revocación'}.</p>
     <Button variant="secondary" disabled={busy} onClick={()=>void submit('revoke')}>Retirar autorización de esta empresa</Button>
    </div>}
    {!details.canAccept&&!details.canRevoke&&<p>Este enlace no permite nuevas decisiones. Solicita una nueva invitación si quieres reconsiderar.</p>}
   </>}
  </section>
 </main></LocalizedClient>;
}
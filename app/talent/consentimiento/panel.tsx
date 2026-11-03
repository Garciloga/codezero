'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
type Invite={positionTitle:string;company:string;status:'invited'|'accepted'|'declined'|'revoked';expiresAt:string;canAccept:boolean;canRevoke:boolean;eligible:boolean;consentPolicyVersion:string;evidenceSharing:boolean};
export default function ConsentPanel({token}:{token:string}){
 const [data,setData]=useState<Invite|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[processing,setProcessing]=useState(false),[sharing,setSharing]=useState(false);
 const [needsLogin,setNeedsLogin]=useState(false);
 useEffect(()=>{let active=true;fetch('/api/talent/consentimiento?token='+encodeURIComponent(token),{cache:'no-store'})
  .then(async r=>{const v=await r.json();if(!r.ok)throw Error(v.code??'UNAVAILABLE');if(active)setData(v);})
  .catch(e=>{if(active){const login=e instanceof Error&&e.message==='TALENT_SIGN_IN_REQUIRED';setNeedsLogin(login);setError(login?'Inicia sesión con el correo al que Garciloga envió esta invitación.':'No se pudo validar la invitación o la cuenta no coincide con la persona invitada.');}});
  return()=>{active=false;};
 },[token]);
 async function decide(decision:'accept'|'decline'|'revoke'|'grant_evidence'|'revoke_evidence'){
  if(busy||!data)return;
  setBusy(true);setError('');
  try{
   const r=await fetch('/api/talent/consentimiento',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({token,decision,processing,sharing,evidenceSharing:decision==='grant_evidence',policyVersion:data.consentPolicyVersion})});
   const body=await r.json();if(!r.ok)throw Error(body.code??'UNAVAILABLE');
   setData(old=>old?{...old,status:body.status,canAccept:false,canRevoke:body.status==='accepted',evidenceSharing:typeof body.evidenceSharing==='boolean'?body.evidenceSharing:decision==='revoke'?false:old.evidenceSharing}:old);
  }catch{setError('No fue posible registrar tu decisión. Revisa si la invitación sigue vigente.');}
  finally{setBusy(false);}
 }
 return <main className="wrap" style={{maxWidth:700,display:'grid',gap:18}}>
  <header className="card"><small>GARCILOGA TALENT · INVITACIÓN PRIVADA</small><h1>Tú decides si se presenta tu perfil.</h1>
   <p>Esta no es una bolsa de empleo. Garciloga te contactó personalmente para solicitar autorización de compartir un resumen de habilidades con una empresa específica.</p></header>
  {error&&<p role="alert">{error}</p>}
  {needsLogin&&<p><Link href={'/login?next='+encodeURIComponent('/talent/consentimiento?token='+token)}>Iniciar sesión para revisar mi invitación</Link></p>}
  {!data&&!error&&<p role="status">Verificando tu invitación…</p>}
  {data&&<section className="card">
   <h2>Información de la invitación</h2><p><strong>Empresa:</strong> {data.company}</p><p><strong>Posición:</strong> {data.positionTitle}</p>
   <p><strong>Estado:</strong> {data.status==='invited'?'Pendiente de tu decisión':data.status==='accepted'?'Consentimiento otorgado':data.status==='revoked'?'Consentimiento retirado':'Invitación rechazada'}</p>
   <p>La aceptación permite mostrar únicamente tu nombre profesional y habilidades para esta solicitud. No autoriza otras búsquedas, comparte correo/teléfono, abre cuentas de empleo ni implica contratación automática. Puedes retirar esta autorización desde aquí. Garciloga no podrá publicar tu perfil si tu consentimiento general de Talent Network se retiró o caducó.</p>
   {data.canAccept&&<div style={{display:'grid',gap:10}}>
    <label><input type="checkbox" checked={processing} onChange={e=>setProcessing(e.target.checked)}/> Acepto el tratamiento de mis datos para evaluar mi perfil en este proceso privado.</label>
    <label><input type="checkbox" checked={sharing} onChange={e=>setSharing(e.target.checked)}/> Autorizo específicamente a Garciloga a presentar mi nombre y habilidades a {data.company} para {data.positionTitle}.</label>
    <button className="btn" disabled={busy||!processing||!sharing} onClick={()=>void decide('accept')}>Autorizar presentación</button>
    <button className="btn secondary" disabled={busy} onClick={()=>void decide('decline')}>Rechazar invitación</button>
   </div>}
   {data.canRevoke&&<section style={{display:'grid',gap:12}}>
     <h3>Compartir evidencias de evaluación</h3>
     <p>El resumen de entrevistas, evaluaciones o roleplays requiere tu permiso adicional para esta empresa. No se comparten documentos privados ni transcripciones. Puedes cambiar tu elección en cualquier momento.</p>
     <p>Permiso de evidencias: <strong>{data.evidenceSharing?'Autorizado':'No autorizado'}</strong></p>
     {data.evidenceSharing?
      <button className="btn secondary" disabled={busy} onClick={()=>void decide('revoke_evidence')}>Retirar permiso de evidencias</button>:
      <button className="btn secondary" disabled={busy||!data.eligible} onClick={()=>void decide('grant_evidence')}>Autorizar resumen de evidencias</button>}
     <button className="btn secondary" disabled={busy} onClick={()=>void decide('revoke')}>Retirar consentimiento y ocultar mi perfil</button>
    </section>}
   {data.status==='invited'&&!data.canAccept&&<p>La invitación está vencida o requiere permisos vigentes. Contacta a Garciloga si deseas resolverlo.</p>}
  </section>}
 </main>;
}

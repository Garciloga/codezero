import {notFound} from 'next/navigation';
import {networkEnvironmentEnabled} from '../../../../lib/talent/network/policy';
import type {Metadata} from 'next';
export const metadata:Metadata={title:'Invitación a postular',robots:{index:false,follow:false}};
/** Página pública de la invitación: la persona decide; sin aceptación no hay candidatura. */
export default async function TalentInvitationPage({searchParams}:{searchParams:Promise<{token?:string;result?:string}>}){
 if(!networkEnvironmentEnabled(process.env))notFound();
 const {token,result}=await searchParams;
 const message=result==='accepted'?'Listo. Ya eres candidata o candidato; el equipo te contactará con los siguientes pasos.':result==='declined'?'Entendido. Retiramos tus permisos y no volveremos a contactarte.':result?'El enlace no es válido o ya caducó. Pide uno nuevo a la persona que te invitó.':null;
 return <main className="wrap" style={{maxWidth:640,padding:'24px 16px'}}>
  <h1>Invitación a postular</h1>
  {message?<p role="status" aria-live="polite">{message}</p>:token?<>
   <p>Una persona de nuestro equipo te invitó a postular. Si aceptas, pasarás a ser candidata o candidato en este proceso. Si no te interesa, retiraremos tus permisos de contacto.</p>
   <p className="muted">No reutilizamos tu CV ni tus evaluaciones sin tu consentimiento específico. Puedes retirar tu permiso en cualquier momento.</p>
   <div style={{display:'flex',flexWrap:'wrap',gap:12}}>
    <form action="/api/talent/invitation" method="post"><input type="hidden" name="token" value={token}/><input type="hidden" name="decision" value="accept"/><button className="btn" style={{minHeight:44}}>Aceptar invitación</button></form>
    <form action="/api/talent/invitation" method="post"><input type="hidden" name="token" value={token}/><input type="hidden" name="decision" value="decline"/><button className="btn secondary" style={{minHeight:44}}>No me interesa</button></form>
   </div></>:<p>Falta el enlace de invitación.</p>}
 </main>;
}

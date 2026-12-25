import LocalizedServer from "../../../components/localization/server";
import {getServerUser} from '../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {validInvitationToken,invitationHash} from '../../../../lib/talent/network/invitation';
import {normalizeEmail,contactHash} from '../../../../lib/talent/network/identity';
import {integrationEnabled} from '../../../../lib/talent/integration/policy';
import {notFound} from 'next/navigation';
import {networkEnvironmentEnabled} from '../../../../lib/talent/network/policy';
import type {Metadata} from 'next';
import { Button, Checkbox } from "../../../ui";
export const metadata:Metadata={title:'Invitación a postular',robots:{index:false,follow:false}};
/** Página pública de la invitación: la persona decide; sin aceptación no hay candidatura. */
export default async function TalentInvitationPage({searchParams}:{searchParams:Promise<{token?:string;result?:string}>}){
 if(!networkEnvironmentEnabled(process.env))notFound();
 const {token,result}=await searchParams;
 let recipient:{company:string;vacancy:string}|null=null;
 if(validInvitationToken(token)&&integrationEnabled(process.env)){
  const {data:{user}}=await getServerUser();
  if(user?.email_confirmed_at&&user.email){
   const {data,error}=await createAdminSupabase().rpc('talent12_invitation_preview',{p_hash:invitationHash(token),p_user:user.id,p_email_hash:contactHash(normalizeEmail(user.email))});
   if(!error&&data)recipient=data;
  }
 }

 const message=result==='accepted'?'La postulación quedó registrada en tu portal privado.':result==='declined'?'Entendido. Retiramos tus permisos y no volveremos a contactarte.':result?'El enlace no es válido o ya caducó. Pide uno nuevo a la persona que te invitó.':null;
 return <LocalizedServer><main className="wrap" style={{maxWidth:640,padding:'24px 16px'}}>
  <h1>Invitación a postular</h1>
  {message?<p role="status" aria-live="polite">{message}</p>:token?<>
   <p>Una persona de nuestro equipo te invitó a postular. Si aceptas, pasarás a ser candidata o candidato en este proceso. Si no te interesa, retiraremos tus permisos de contacto.</p>
   <p className="muted">No reutilizamos tu CV ni tus evaluaciones sin tu consentimiento específico. Puedes retirar tu permiso en cualquier momento.</p>
   <div style={{display:'flex',flexWrap:'wrap',gap:12}}>
    {recipient?<form action="/api/talent/invitation" method="post"><h2 translate="no">{recipient.vacancy}</h2><p>Empresa destinataria: <span translate="no">{recipient.company}</span></p><input type="hidden" name="token" value={token}/><input type="hidden" name="decision" value="accept"/><fieldset><legend>Permisos para esta postulación · candidate-v1</legend>
     <p>Inicia sesión con el correo confirmado al que se dirigió la invitación. Puedes retirar estos permisos en tu portal.</p>
     <Checkbox name="processing" isRequired>Autorizo tratar mis datos para esta postulación.</Checkbox>
     <Checkbox name="sharing" isRequired>Autorizo compartir mi candidatura con la empresa de esta vacante.</Checkbox>
     <Checkbox name="assessments">Autorizo participar en las evaluaciones de este proceso.</Checkbox>
     <Checkbox name="talent_pool">Autorizo conservar mi perfil en la bolsa de talento de esta empresa.</Checkbox>
     </fieldset><Button type="submit">Aceptar y postular</Button></form>:<p><a href={"/login?next="+encodeURIComponent("/talento/invitacion?token="+token)}>Inicia sesión con el correo confirmado de la invitación</a> para revisar la empresa y la vacante antes de autorizar tu postulación.</p>}
    <form action="/api/talent/invitation" method="post"><input type="hidden" name="token" value={token}/><input type="hidden" name="decision" value="decline"/><Button variant="secondary" type="submit">No me interesa</Button></form>
   </div></>:<p>Falta el enlace de invitación.</p>}
 </main></LocalizedServer>;
}

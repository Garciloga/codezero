"use client";
import {useState,type FormEvent} from 'react';
import LocalizedContent from './localization/client';
import { Button, Checkbox, Select, TextArea, TextField } from "../ui";
export default function OwnerUserCreate(){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[link,setLink]=useState('');
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const form=event.currentTarget;setBusy(true);setMessage('');setLink('');
  try{const response=await fetch('/api/admin/users/create',{method:'POST',body:new FormData(form)});const result=await response.json();
   if(!response.ok){setMessage(result.error==='EMAIL_RATE_LIMITED'?'Se alcanzó el límite de correos de invitación. No reintentes enviar por ahora. Si necesitas crear una cuenta nueva, desmarca «Enviar invitación por correo» para generar un enlace privado; no crees otra cuenta si el usuario ya existe.':result.error==='INVITATION_FAILED'?'El proveedor no pudo enviar la invitación. Revisa la configuración de correo y el estado de la cuenta antes de reintentar. También puedes crear una cuenta nueva sin enviar correo.':result.error==='USER_EXISTS'?'El usuario ya existe. Puedes cambiar su acceso en la tabla de usuarios.':result.error==='ACCESS_PENDING'?'La cuenta se creó, pero falta asignar el acceso. Búscala en la tabla de usuarios para completar el alta.':'No se pudo crear. Revisa los datos e inténtalo nuevamente.');return;}
   setLink(result.setupUrl??'');setMessage(result.invitationSent?'Usuario creado. El proveedor aceptó el envío de la invitación; revisa también spam.':'Usuario creado sin cobro ni suscripción de Stripe. Comparte el enlace con su destinatario para verificar el correo y elegir su contraseña.');form.reset();
  }catch{setMessage('No pudimos confirmar el alta. Actualiza la tabla antes de volver a intentarlo.');}finally{setBusy(false);}
 }
 return <LocalizedContent><section className="card"><h2>Agregar usuario sin Stripe</h2><p>Solo el propietario de Garciloga puede dar este acceso. Las cuentas nuevas son alumnos; este formulario nunca crea propietarios ni administradores.</p>
 <form className="owner-user-form" onSubmit={submit}><TextField label="Nombre completo" name="full_name" maxLength={100} minLength={2} isRequired /><TextField label="Correo del usuario" name="email" maxLength={200} isRequired type="email" /><Select label="Acceso asignado" name="plan_name" defaultValue="free" options={[{ id: "free", label: "Free" }, { id: "starter", label: "Starter" }, { id: "pro", label: "Pro" }, { id: "enterprise", label: "Enterprise" }]} /><Checkbox defaultSelected name="send_invitation" value="1">Enviar invitación por correo</Checkbox><Button type="submit" disabled={busy}>{busy?'Creando…':'Crear usuario sin cobro'}</Button></form>
 <p className="muted">Si el usuario ya figura en la tabla, revisa su estado y acceso; no lo vuelvas a crear. El envío de invitaciones depende del límite y configuración de correo de Supabase.</p>
 <p role="status">{message}</p>{link&&<><TextArea label="Enlace privado de activación" value={link} rows={4} /><Button variant="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(link);setMessage('Enlace copiado. Compártelo únicamente con el destinatario.');}catch{setMessage('Selecciona y copia el enlace de activación.');}}}>Copiar enlace</Button><p>El enlace es de un solo uso y vence según la configuración de autenticación. Elegiste compartir el enlace sin enviar correo.</p><a className="btn secondary" href="/admin">Actualizar tabla de usuarios</a></>}</section></LocalizedContent>;
}


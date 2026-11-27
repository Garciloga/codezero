'use client';
import {useEffect,useRef} from 'react';
import LocalizedContent from './localization/client';
import { Button } from "../ui";
export default function SupportSessionBanner({expires}:{expires:number}){
 const form=useRef<HTMLFormElement>(null);
 useEffect(()=>{const timer=setTimeout(()=>form.current?.requestSubmit(),Math.max(0,expires-Date.now()));return()=>clearTimeout(timer);},[expires]);
 return <LocalizedContent><aside className="support-session-banner" aria-label="Revisión de soporte"><strong>Estás viendo la cuenta del usuario · solo lectura</strong><p>Sesión de soporte de 20 minutos. Los cambios y las compras están bloqueados.</p><form ref={form} method="post" action="/api/admin/users/return"><Button variant="secondary" type="submit">Volver a mi cuenta de propietario</Button></form></aside></LocalizedContent>;
}

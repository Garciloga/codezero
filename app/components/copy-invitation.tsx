'use client';
import {useState} from 'react';
import LocalizedContent from './localization/client';
import { Button } from "../ui";
export default function CopyInvitation({path}:{path:string}){const [status,setStatus]=useState('');return <LocalizedContent><div><a href={path}>Abrir enlace de invitación</a> <Button variant="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(new URL(path,location.origin).href);setStatus('Enlace copiado');}catch{setStatus('Abre el enlace para copiar la dirección');}}}>Copiar enlace</Button><p role="status">{status}</p></div></LocalizedContent>;}

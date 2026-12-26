'use client';
import LocalizedClient from "./localization/client";
import {useEffect,useState} from 'react';
import {ANNOUNCEMENT_KINDS,type AnnouncementDisplay} from '../../lib/announcements';
import './announcement-banner.css';
import { Button } from "../ui";
export default function AnnouncementBanner({announcements,locale='es'}:{announcements:AnnouncementDisplay[];locale?:string}){
 const [hidden,setHidden]=useState<string[]>([]),[error,setError]=useState(false);
 const copy=locale==='en'?{hide:'Dismiss',error:'Could not save. Try again.'}:locale==='pt'?{hide:'Ocultar',error:'Não foi possível salvar. Tente novamente.'}:locale==='fr'?{hide:'Masquer',error:'Enregistrement impossible. Réessayez.'}:{hide:'Ocultar',error:'No se pudo guardar. Intenta de nuevo.'};
 useEffect(()=>{for(const a of announcements){const form=new FormData();form.set('action','read');form.set('id',a.id);void fetch('/api/announcements',{method:'POST',body:form}).catch(()=>{});}},[announcements]);
 async function dismiss(id:string){const form=new FormData();form.set('action','dismiss');form.set('id',id);try{const response=await fetch('/api/announcements',{method:'POST',body:form});if(!response.ok)throw Error();setHidden(h=>[...h,id]);setError(false);}catch{setError(true);}}
 return <LocalizedClient><div className="suite-announcements">{announcements.filter(a=>!hidden.includes(a.id)).map(a=><section key={a.id} className="suite-announcement" data-tone={a.tone} data-critical={a.priority===3?'true':undefined} role={a.priority===3?'alert':'status'} aria-label={a.title}><div><small>{ANNOUNCEMENT_KINDS[a.kind]}</small><h2>{a.title}</h2><p>{a.body}</p></div>{a.dismissible&&<Button variant="secondary" onClick={()=>void dismiss(a.id)} aria-label={copy.hide+': '+a.title}>{copy.hide}</Button>}</section>)}{error&&<p role="alert">{copy.error}</p>}</div></LocalizedClient>;
}

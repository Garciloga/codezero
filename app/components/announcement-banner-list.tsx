'use client';
import {useState} from 'react';
import LocalizedContent from './localization/client';
import {ANNOUNCEMENT_KINDS} from '../../lib/announcements-policy.mjs';
type Item={id:string;kind:keyof typeof ANNOUNCEMENT_KINDS;title:string;body:string;priority:'info'|'warning'|'critical';mandatory:boolean};
export default function AnnouncementBannerList({items}:{items:Item[]}){
 const [hidden,setHidden]=useState<string[]>([]);const [error,setError]=useState('');
 async function dismiss(id:string){
  setHidden(h=>[...h,id]);setError('');
  const res=await fetch('/api/announcements/dismiss',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id})}).catch(()=>null);
  if(!res?.ok){setHidden(h=>h.filter(x=>x!==id));setError('No pudimos guardar tu preferencia. Intenta de nuevo.');}
 }
 const visible=items.filter(i=>!hidden.includes(i.id));
 if(!visible.length&&!error)return null;
 return <LocalizedContent><section className="announcement-stack" aria-label="Comunicados de Garciloga">
  {visible.map(a=><div key={a.id} className={'announcement-banner announcement-'+a.priority} role={a.priority==='critical'?'alert':'status'}>
   <span className="announcement-kind">{ANNOUNCEMENT_KINDS[a.kind]??'Comunicado'}</span>
   <div className="announcement-copy"><strong>{a.title}</strong><p>{a.body}</p></div>
   {!a.mandatory&&<button type="button" className="announcement-close" aria-label={'Cerrar comunicado: '+a.title} onClick={()=>dismiss(a.id)}>×</button>}
  </div>)}
  {error&&<p className="announcement-error" role="alert">{error}</p>}
 </section></LocalizedContent>;
}

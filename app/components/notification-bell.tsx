'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useLanguage} from './localization/provider';
import LocalizedContent from './localization/client';
import LineIcon from './line-icon';
import type {Notice} from '../../lib/notification-types';
import {requestNotificationFeed} from '../../lib/notification-request-coalescer.mjs';
export default function NotificationBell({userId}:{userId?:string|null}={}){
 const {locale}=useLanguage(),path=usePathname();
 const [feed,setFeed]=useState<{notices:Notice[];status:'loading'|'ready'|'unavailable'}>({notices:[],status:'loading'});
 useEffect(()=>{let active=true;setFeed({notices:[],status:'loading'});
  // The desktop sidebar and toolbar mount two bells at once. Share only the
  // currently pending authenticated request, never cache private notices.
  void requestNotificationFeed((userId??'visitor')+'|'+locale)
    .then(d=>{if(active)setFeed({notices:Array.isArray(d.notices)?d.notices:[],status:d.incomplete?'unavailable':'ready'});})
    .catch(()=>{if(active)setFeed({notices:[],status:'unavailable'});});
  return ()=>{active=false;};
 },[path,locale,userId]);
 const count=feed.notices.filter(n=>!n.read).length;
 return <LocalizedContent><><Link prefetch={false} className="notification-mobile-link" href="/notifications" aria-label={count ? `Avisos: ${count} sin leer` : "Avisos"}><LineIcon kind="bell"/>{count>0&&<span className="pill">{count>99?"99+":count}</span>}</Link><details className="notification-bell"><summary>Avisos {count>0&&<span className="pill">{count}</span>}</summary><div className="card notification-popover">
 {feed.status==='unavailable'&&<p role="status">Avisos no disponibles</p>}
 {feed.notices.filter(n=>!n.read).slice(0,3).map(n=><p key={n.id}><Link href={n.href}>{n.title}</Link></p>)}
 {!count&&feed.status==='ready'&&<p className="gds-empty-inline">No hay avisos sin leer.</p>}
 <Link className="btn secondary" href="/notifications">Ver todos los avisos</Link></div></details></></LocalizedContent>;
}

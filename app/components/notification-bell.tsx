'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useLanguage} from './localization/provider';
import LocalizedContent from './localization/client';
import LineIcon from './line-icon';
import type {Notice} from '../../lib/notification-types';
export default function NotificationBell(){
 const {locale}=useLanguage(),path=usePathname();
 const [feed,setFeed]=useState<{notices:Notice[];status:'loading'|'ready'|'unavailable'}>({notices:[],status:'loading'});
 useEffect(()=>{let active=true;const controller=new AbortController();setFeed({notices:[],status:'loading'});
  // A bounded read-only request may finish during navigation without an unload cancellation.
  void fetch('/api/notifications',{cache:'no-store',signal:controller.signal}).then(async r=>{
   if(!r.ok)throw Error('NOTIFICATIONS_UNAVAILABLE');
   return r.json();
  }).then(d=>{if(active)setFeed({notices:d.notices??[],status:d.incomplete?'unavailable':'ready'});})
  .catch(()=>{if(active)setFeed({notices:[],status:'unavailable'});});
  return ()=>{active=false;controller.abort();};
 },[path,locale]);
 const count=feed.notices.filter(n=>!n.read).length;
 return <LocalizedContent><><Link prefetch={false} className="notification-mobile-link" href="/notifications" aria-label={count ? `Avisos: ${count} sin leer` : "Avisos"}><LineIcon kind="bell"/>{count>0&&<span className="pill">{count>99?"99+":count}</span>}</Link><details className="notification-bell"><summary>Avisos {count>0&&<span className="pill">{count}</span>}</summary><div className="card notification-popover">
 {feed.status==='unavailable'&&<p role="status">Avisos no disponibles</p>}
 {feed.notices.filter(n=>!n.read).slice(0,3).map(n=><p key={n.id}><Link href={n.href}>{n.title}</Link></p>)}
 {!count&&feed.status==='ready'&&<p className="gds-empty-inline">No hay avisos sin leer.</p>}
 <Link className="btn secondary" href="/notifications">Ver todos los avisos</Link></div></details></></LocalizedContent>;
}

import Link from 'next/link';
import {redirect} from 'next/navigation';
import {loadNotices} from '../../lib/notifications-server';
import {NOTICE_TYPES} from '../../lib/notification-types';
import LocalizedContent from '../components/localization/server';
export default async function Notifications(){
 let d;
 try{d=await loadNotices();}catch{
  return <LocalizedContent><main className="wrap gx-page"><h1>Avisos</h1><section className="gx-panel" role="alert"><p>No pudimos cargar tus avisos. Inténtalo de nuevo.</p><Link className="gx-button" href="/notifications">Reintentar</Link><Link href="/inicio">Mi Garciloga</Link></section></main></LocalizedContent>;
 }
 if(!d)redirect('/login');
 return <LocalizedContent><main className="wrap gx-page"><header className="gx-heading"><h1>Avisos</h1><p>Actividad de los últimos 90 días dentro de tu alcance.</p></header>
 {d.unavailable.length>0&&<section className="gx-panel" role="status"><p>Algunos avisos no están disponibles. Puedes reintentar sin salir de esta página.</p><Link className="gx-text-link" href="/notifications">Reintentar</Link></section>}
 <form action="/api/notifications" method="post"><button className="btn secondary" name="action" value="read_all" disabled={!d.notices.some(n=>!n.read)}>Marcar todo como leído</button></form>
 <div className="notice-list">{d.notices.map(n=><article className="card" key={n.id}><span className="pill">{NOTICE_TYPES[n.type]} · {n.read?'Leído':'Sin leer'}</span><h2><Link prefetch={false} href={n.href}>{n.title}</Link></h2><time dateTime={n.at}>{n.at.slice(0,10)}</time>{!n.read&&<form action="/api/notifications" method="post"><input type="hidden" name="id" value={n.id}/><button className="btn secondary" name="action" value="read">Marcar como leído</button></form>}</article>)}</div>
 {!d.notices.length&&!d.unavailable.length&&<p>No hay avisos para mostrar.</p>}<Link href="/profile">Preferencias de avisos</Link></main></LocalizedContent>;
}

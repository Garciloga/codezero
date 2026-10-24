import Link from 'next/link';
import {notificationEmailEnabled,notificationEmailSandboxEnabled} from '../../lib/notification-email-policy.mjs';
import {redirect} from 'next/navigation';
import {loadNotices} from '../../lib/notifications-server';
import {NOTICE_TYPES} from '../../lib/notification-types';
import LocalizedContent from '../components/localization/server';
import StateMessage from '../components/state-message';
import {actionCenter} from '../../lib/action-center.mjs';
export default async function Notifications({searchParams}:{searchParams:Promise<{vista?:string}>}){
 const {vista}=await searchParams;
 let d;
 try{d=await loadNotices();}catch{
  return <LocalizedContent><main className="wrap gx-page"><h1>Avisos</h1><StateMessage kind="error" title="No pudimos cargar tus avisos. Inténtalo de nuevo." actions={[{href:"/notifications",label:"Reintentar"},{href:"/inicio",label:"Mi Garciloga"}]}/></main></LocalizedContent>;
 }
 if(!d)redirect('/login');
 const c=actionCenter(d.notices,vista);
 const views=[['todo','Por hacer'],['avisos','Avisos'],['todos','Todo']] as const;
 return <LocalizedContent><main className="wrap gx-page"><header className="gx-heading"><h1>Tareas y avisos</h1><p>Actividad de los últimos 90 días dentro de tu alcance.</p></header>
 <nav className="action-center-views" aria-label="Filtrar tareas y avisos">{views.map(([key,label])=><Link prefetch={false} key={key} href={'/notifications?vista='+key} aria-current={c.view===key?'page':undefined} className={c.view===key?'btn':'btn secondary'}>{label} ({c.counts[key]})</Link>)}</nav>
 {d.unavailable.length>0&&<section className="gx-panel" role="status"><p>Algunos avisos no están disponibles. Puedes reintentar sin salir de esta página.</p><Link className="gx-text-link" href="/notifications">Reintentar</Link></section>}
 <form action="/api/notifications" method="post"><button className="btn secondary" name="action" value="read_all" disabled={!d.notices.some(n=>!n.read)}>Marcar todo como leído</button></form>
 <div className="notice-list">{c.items.map(n=><article className="card" key={n.id}><span className="pill">{NOTICE_TYPES[n.type]} · {n.read?'Leído':'Sin leer'}</span><h2><Link prefetch={false} href={n.href}>{n.title}</Link></h2><time dateTime={n.at}>{n.at.slice(0,10)}</time>{!n.read&&<form action="/api/notifications" method="post"><input type="hidden" name="id" value={n.id}/><button className="btn secondary" name="action" value="read">Marcar como leído</button></form>}</article>)}</div>
 {!c.items.length&&!d.unavailable.length&&<StateMessage kind="empty" title={c.view==='todo'?'No tienes tareas pendientes.':'No hay avisos para mostrar.'}/>}<Link href="/profile">Preferencias de avisos</Link>{notificationEmailEnabled()&&<p><Link href="/notifications/email-settings">Preferencias de correo</Link></p>}{notificationEmailSandboxEnabled()&&<p><Link href="/notifications/organizations">Administrar notificaciones de organizaciones · sandbox</Link></p>}</main></LocalizedContent>;
}

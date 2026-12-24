import Link from 'next/link';
import {notificationEmailEnabled,notificationEmailSandboxEnabled} from '../../lib/notification-email-policy.mjs';
import {redirect} from 'next/navigation';
import {loadNotices} from '../../lib/notifications-server';
import {NOTICE_TYPES} from '../../lib/notification-types';
import LocalizedContent from '../components/localization/server';
import {localeContext} from '../../lib/localization/server';
import {noticeCardText} from '../../lib/horizonte/notice-titles';
import StateMessage from '../components/state-message';
import "../design-system/tokens.css";
import "../design-system/app-components.css";
import {actionCenter} from '../../lib/action-center.mjs';
import { Button } from "../ui";
export default async function Notifications({searchParams}:{searchParams:Promise<{vista?:string}>}){
 const {vista}=await searchParams;
 let d;
 try{d=await loadNotices();}catch{
  return <LocalizedContent><main className="wrap gx-page" data-hz-clean><h1>Avisos</h1><StateMessage kind="error" title="No pudimos cargar tus avisos. Inténtalo de nuevo." actions={[{href:"/notifications",label:"Reintentar"},{href:"/inicio",label:"Mi Garciloga"}]}/></main></LocalizedContent>;
 }
 if(!d)redirect('/login');
 const {locale}=await localeContext(),label=(text:string)=>noticeCardText(text,locale);
 const c=actionCenter(d.notices,vista);
 const needsAction=new Set(['assignment','review','invitation','ticket']);
 const noticeGroups=[{title:'Acciones y seguimiento',items:c.items.filter(n=>needsAction.has(n.type))},{title:'Actividad e información',items:c.items.filter(n=>!needsAction.has(n.type))}].filter(group=>group.items.length>0);
 const views=[['todo','Por hacer'],['avisos','Avisos'],['todos','Todo']] as const;
 return <LocalizedContent><main className="wrap gx-page gds-app" data-hz-clean><header className="gx-heading"><p className="gx-eyebrow">CENTRO DE AVISOS</p><h1>Tareas y avisos</h1><p>Actividad de los últimos 90 días dentro de tu alcance.</p></header>
 <div className="gds-toolbar"><nav className="action-center-views" aria-label="Filtrar tareas y avisos">{views.map(([key,name])=><Link prefetch={false} key={key} href={'/notifications?vista='+key} aria-current={c.view===key?'page':undefined} className={c.view===key?'btn':'btn secondary'}>{name} ({c.counts[key]})</Link>)}</nav>
 {d.unavailable.length>0&&<section className="gx-panel" role="status"><p>Algunos avisos no están disponibles. Puedes reintentar sin salir de esta página.</p><Link className="gx-text-link" href="/notifications">Reintentar</Link></section>}
 <form action="/api/notifications" method="post"><Button variant="secondary" type="submit" name="action" value="read_all" disabled={!d.notices.some(n=>!n.read)}>Marcar todo como leído</Button></form></div>
 <div className="ox21-notice-groups">{noticeGroups.map(group=><section className="ox21-notice-group" key={group.title} aria-label={group.title}><h2>{group.title} · {group.items.length}</h2>{group.items.map(n=><article className="card ox21-notice-card" key={n.id}><header><span className="pill">{label(NOTICE_TYPES[n.type])} · {label(n.read?'Leído':'Sin leer')}</span><time dateTime={n.at}>{n.at.slice(0,10)}</time></header><h3>{n.title}</h3><footer><Link prefetch={false} href={n.href}>Abrir aviso y continuar →</Link>{!n.read&&<form action="/api/notifications" method="post"><input type="hidden" name="id" value={n.id}/><Button variant="secondary" type="submit" name="action" value="read">{label('Marcar leído')}</Button></form>}</footer></article>)}</section>)}</div>
 {!c.items.length&&!d.unavailable.length&&<StateMessage kind="empty" title={c.view==='todo'?'No tienes tareas pendientes.':'No hay avisos para mostrar.'}/>}<div className="gds-app-actions"><Link className="btn secondary" href="/profile">Preferencias de avisos</Link>{notificationEmailEnabled()&&<Link className="btn secondary" href="/notifications/email-settings">Preferencias de correo</Link>}</div>{notificationEmailSandboxEnabled()&&<p><Link href="/notifications/organizations">Administrar notificaciones de organizaciones · sandbox</Link></p>}</main></LocalizedContent>;
}

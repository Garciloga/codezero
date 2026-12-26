import {redirect} from 'next/navigation';
import Link from 'next/link';
import {workspaceUser} from '../../../lib/workspace-server';
import {notificationEmailEnabled,notificationEmailSandboxEnabled} from '../../../lib/notification-email-policy.mjs';
import NotificationEmailPreferences from '../../components/notification-email-preferences';
import {createAdminSupabase} from '../../../lib/admin';
import {EMAIL_NOTICE_TYPES} from '../../../lib/notification-email-policy.mjs';
import {localeContext} from '../../../lib/localization/server';
import '../../design-system/app-components.css';
import { Button } from "../../ui";

export const dynamic='force-dynamic';

export default async function NotificationEmailSettings({searchParams}:{searchParams:Promise<{correo?:string}>}){
 if(!notificationEmailEnabled())redirect('/notifications');
 // Self-service cancellation of scheduled emails remains a sandbox-only feature.
 const scheduling=notificationEmailSandboxEnabled();
 const session=await workspaceUser();
 if(!session)redirect('/login');
 const {correo}=await searchParams;
 const [pending,language]=await Promise.all([
  scheduling?createAdminSupabase().from('notification_email_outbox')
   .select('id,category,scheduled_for').eq('user_id',session.user.id)
   .eq('status','pending').eq('attempts',0).gt('scheduled_for',new Date().toISOString())
   .order('scheduled_for',{ascending:true}).limit(20):Promise.resolve({data:null,error:null}),
  localeContext()
 ]);
 const words={
  es:{title:'Correos programados',intro:'Puedes cancelar un correo futuro antes de que comience su procesamiento.',cancel:'Cancelar',done:'Correo programado cancelado.',error:'No se pudieron consultar los correos.',none:'No hay correos programados.'},
  en:{title:'Scheduled emails',intro:'Cancel a future email before processing begins.',cancel:'Cancel',done:'Scheduled email cancelled.',error:'Scheduled emails unavailable.',none:'No scheduled emails.'},
  pt:{title:'E-mails agendados',intro:'Cancele um e-mail futuro antes do processamento.',cancel:'Cancelar',done:'E-mail agendado cancelado.',error:'Lista indisponível.',none:'Nenhum e-mail agendado.'},
  fr:{title:'E-mails programmés',intro:'Annulez un e-mail futur avant son traitement.',cancel:'Annuler',done:'E-mail programmé annulé.',error:'Liste indisponible.',none:'Aucun e-mail programmé.'}
 } as const;
 const w=words[language.locale as keyof typeof words]??words.es;
 return <main className="wrap gx-page gds-app">
  <p><Link href="/notifications">← Volver a avisos</Link></p>
  <header className="gx-heading"><p className="gx-eyebrow">Centro de avisos · Correo</p><h1>Preferencias de correo</h1>
   <p>Los correos automáticos están desactivados por defecto. Actívalos solo para los tipos de aviso que quieras recibir.</p></header>
  <NotificationEmailPreferences userId={session.user.id} status={correo}/>
  {scheduling&&<section className="card">
   <h2>{w.title}</h2><p className="muted">{w.intro}</p>
   {correo==='cancelado'&&<p role="status" className="gds-callout">{w.done}</p>}
   {pending.error&&<p role="alert" className="gds-callout">{w.error}</p>}
   {!pending.error&&!pending.data?.length&&<p className="gds-empty-inline">{w.none}</p>}
   {!pending.error&&pending.data?.length&&<ul className="gds-row-list">{pending.data.map(item=><li key={item.id}>
    <span>{EMAIL_NOTICE_TYPES.includes(item.category)?item.category:'Aviso'} · <time dateTime={item.scheduled_for}>{new Date(item.scheduled_for).toISOString().replace('T',' ').slice(0,16)} UTC</time></span>
    <form action="/api/notifications/email-schedule" method="post">
     <input type="hidden" name="action" value="cancel"/>
     <input type="hidden" name="id" value={item.id}/>
     <Button variant="secondary" type="submit">{w.cancel}</Button>
    </form>
   </li>)}</ul>}
  </section>}
 </main>;
}

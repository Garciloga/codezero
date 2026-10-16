import {redirect} from 'next/navigation';
import Link from 'next/link';
import {workspaceUser} from '../../../lib/workspace-server';
import {notificationEmailSandboxEnabled} from '../../../lib/notification-email-policy.mjs';
import NotificationEmailPreferences from '../../components/notification-email-preferences';

export const dynamic='force-dynamic';

export default async function NotificationEmailSettings({searchParams}:{searchParams:Promise<{correo?:string}>}){
 if(!notificationEmailSandboxEnabled())redirect('/notifications');
 const session=await workspaceUser();
 if(!session)redirect('/login');
 const {correo}=await searchParams;
 return <main className="wrap">
  <p><Link href="/notifications">← Volver a avisos</Link></p>
  <h1>Preferencias de correo</h1>
  <p>Los correos automáticos están desactivados por defecto y solamente disponibles en un sandbox local autorizado.</p>
  <NotificationEmailPreferences userId={session.user.id} status={correo}/>
 </main>;
}

import LocalizedServer from "../../components/localization/server";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {workspaceUser} from '../../../lib/workspace-server';
import {createAdminSupabase} from '../../../lib/admin';
import {notificationEmailSandboxEnabled} from '../../../lib/notification-email-policy.mjs';
import '../../design-system/app-components.css';
export const dynamic='force-dynamic';
export default async function NotificationOrganizations(){
 if(!notificationEmailSandboxEnabled())redirect('/notifications');
 const session=await workspaceUser();
 if(!session)redirect('/login');
 const {data:memberships,error}=await session.supabase.from('organization_memberships')
  .select('organization_id').eq('user_id',session.user.id).eq('active',true)
  .in('role',['owner','admin']).limit(30);
 if(error)throw Error('NOTIFICATION_ORG_UNAVAILABLE');
 const ids=[...new Set((memberships??[]).map(row=>row.organization_id))];
 const {data:organizations,error:orgError}=ids.length
  ?await createAdminSupabase().from('organizations').select('id,name')
   .in('id',ids).eq('active',true).limit(30)
  :{data:[],error:null};
 if(orgError)throw Error('NOTIFICATION_ORG_UNAVAILABLE');
 return <LocalizedServer><main className="wrap gx-page gds-app">
  <p><Link href="/notifications">← Avisos</Link></p><header className="gx-heading"><p className="gx-eyebrow">Sandbox · Solo pruebas</p><h1>Administrar notificaciones empresariales</h1>
  <p>Solo organizaciones activas donde tu membresía es propietaria o administradora. Funcionalidad de pruebas locales. El modo por defecto simula las entregas; cualquier envío QA externo requiere aprobación separada.</p></header>
  {(organizations??[]).length?<nav className="gds-link-grid" aria-label="Organizaciones">{organizations!.map(o=><Link key={o.id} href={`/notifications/organization/${o.id}`}><span translate="no">{o.name}</span></Link>)}</nav>:<p className="card gds-empty-inline">No administras organizaciones habilitadas.</p>}
 </main></LocalizedServer>;
}

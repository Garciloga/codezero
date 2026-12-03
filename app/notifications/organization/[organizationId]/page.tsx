import Link from 'next/link';
import {notFound} from 'next/navigation';
import {notificationOrganizationAdminContext} from '../../../../lib/notification-org-server';
import {EMAIL_NOTICE_TYPES} from '../../../../lib/notification-email-policy.mjs';
import {NOTICE_TYPES} from '../../../../lib/notification-types';
import {diagnoseNotificationEmailJob,summarizeNotificationEmailHealth} from '../../../../lib/notification-email-health.mjs';
import '../../../design-system/app-components.css';
import { Button, Select, TextArea, TextField } from "../../../ui";
export const dynamic='force-dynamic';
type PageProps={params:Promise<{organizationId:string}>,searchParams:Promise<{result?:string}>};
export default async function NotificationOrganizationPage({params,searchParams}:PageProps){
 const {organizationId}=await params;
 const context=await notificationOrganizationAdminContext(organizationId);
 if(!context)notFound();
 const {result}=await searchParams;
 const [templates,deliveries]=await Promise.all([
  context.admin.from('notification_email_templates').select('category,locale,subject,body,updated_at')
   .eq('organization_id',organizationId).order('category').order('locale').limit(40),
  context.admin.from('notification_email_outbox')
   .select('id,status,attempts,scheduled_for,next_attempt_at,locked_at,created_at,last_error_code')
   .eq('organization_id',organizationId).order('created_at',{ascending:false}).limit(50)
 ]);
 if(templates.error||deliveries.error)throw Error('NOTIFICATION_ADMIN_UNAVAILABLE');
 // Never query event history without first resolving an authorized tenant-scoped job list.
 const jobIds=(deliveries.data??[]).map(row=>row.id);
 const history=jobIds.length
  ?await context.admin.from('notification_email_events')
   .select('job_id,attempt_no,status,occurred_at,error_code')
   .in('job_id',jobIds).order('occurred_at',{ascending:false}).limit(150)
  :{data:[],error:null};
 if(history.error)throw Error('NOTIFICATION_AUDIT_UNAVAILABLE');
 const now=Date.now();
 const health=summarizeNotificationEmailHealth(deliveries.data??[],now);
 const healthLabels:Record<string,string>={
  'scheduled':'Programado','waiting-retry':'Esperando reintento','ready':'Listo',
  'overdue':'Atrasado','processing':'En proceso','lease-expired':'Trabajador vencido',
  'awaiting-receipt':'Pendiente de acuse','delivered':'Entregado','bounced':'Rebotado',
  'complained':'Queja','simulated':'Simulado','suppressed':'Suprimido',
  'dead':'Sin más reintentos','cancelled':'Cancelado','unknown':'Sin diagnóstico'
 };
 const counts=new Map<string,number>();
 for(const row of deliveries.data??[])counts.set(row.status,(counts.get(row.status)??0)+1);
 return <main className="wrap gx-page gds-app">
  <p><Link href="/notifications/organizations">← Organizaciones</Link></p>
  <header className="gx-heading"><p className="gx-eyebrow">SANDBOX · SOLO PRUEBAS</p><h1>Notificaciones de <span translate="no">{context.organization.name}</span></h1>
  <p>Configura únicamente texto plano para correos de prueba. Los enlaces siempre se generan internamente. Los destinatarios deben haber aceptado recibir este tipo de mensaje.</p></header>
  {result==='saved'&&<p role="status" className="gds-callout">Plantilla guardada.</p>}
  {result==='removed'&&<p role="status" className="gds-callout">Plantilla eliminada.</p>}
  {result==='error'&&<p role="alert" className="gds-callout">No se pudo guardar la configuración.</p>}
  <div className="gds-split">
  <div className="gds-split-main">
  <section className="card"><h2>Plantillas guardadas</h2>
   {templates.data?.length?<ul className="gds-row-list">{templates.data.map(t=><li key={t.category+':'+t.locale}>
    <span><strong>{NOTICE_TYPES[t.category as keyof typeof NOTICE_TYPES]??t.category} · {t.locale.toUpperCase()}</strong>
    <small translate="no">{t.subject}</small></span>
    <form method="post" action={`/api/notifications/organization/${organizationId}/templates`}>
     <input name="action" type="hidden" value="remove"/>
     <input name="category" type="hidden" value={t.category}/>
     <input name="locale" type="hidden" value={t.locale}/>
     <Button variant="secondary" type="submit">Eliminar plantilla</Button>
    </form>
   </li>)}</ul>:<p className="gds-empty-inline">No hay personalizaciones. Se usan las plantillas generales seguras.</p>}
  </section>
  </div>
  <aside className="gds-split-side">
   <form className="card" method="post" action={`/api/notifications/organization/${organizationId}/templates`}>
    <h2>Personalizar plantilla</h2>
    <input type="hidden" name="action" value="save"/>
    <Select label="Evento" name="category" mark="required" options={[...EMAIL_NOTICE_TYPES.map((key) => ({ id: String(key), label: String(NOTICE_TYPES[key as keyof typeof NOTICE_TYPES]) }))]} />
    <Select label="Idioma" name="locale" defaultValue="es" options={[...['es','en','pt','fr'].map((lang) => ({ id: String(lang), label: String(lang.toUpperCase()) }))]} />
    <TextField label="Asunto" name="subject" maxLength={120} minLength={4} placeholder="Actualización del equipo" isRequired />
    <TextArea label="Mensaje" name="body" maxLength={600} minLength={8} placeholder="Hay novedades disponibles en tu espacio de trabajo." isRequired rows={4} />
    <Button type="submit">Guardar plantilla</Button>
   </form>
  </aside>
  </div>
  <section className="card"><h2>Seguimiento de envíos</h2>
   <p>Estados en los últimos 50 trabajos de esta organización; no incluye destinatarios ni contenido. «Aceptado» no significa «entregado».</p>
   {counts.size?<ul className="gds-check-list">{[...counts].map(([state,total])=><li key={state}>{state}: <strong>{total}</strong></li>)}</ul>:<p className="gds-empty-inline">No hay trabajos registrados.</p>}
   <p role="status">Diagnóstico de estos últimos 50 trabajos: {health.overdue} atrasados · {health.leaseExpired} trabajadores vencidos · {health.unknown} sin diagnóstico. No representa toda la cola.</p>
   <div className="gds-table-scroll"><table><thead><tr><th>Estado</th><th>Diagnóstico</th><th>Intentos</th><th>Programado</th><th>Próximo intento</th><th>Error técnico</th></tr></thead><tbody>
    {(deliveries.data??[]).map((row,i)=><tr key={i}>
      <td>{row.status}</td><td>{healthLabels[diagnoseNotificationEmailJob(row,now)]}</td><td>{row.attempts}</td><td>{row.scheduled_for?.slice(0,16).replace('T',' ')}</td>
      <td>{row.next_attempt_at?.slice(0,16).replace('T',' ')}</td><td>{row.last_error_code??'—'}</td>
    </tr>)}
   </tbody></table></div>
  </section>
  <section className="card"><h2>Historial técnico de intentos</h2>
   <p>Últimos 150 eventos vinculados únicamente a los 50 trabajos mostrados. Sin direcciones de correo ni contenido.</p>
   <div className="gds-table-scroll"><table><thead><tr><th>Fecha</th><th>Estado</th><th>Intento</th><th>Motivo</th></tr></thead><tbody>
    {(history.data??[]).map((event,i)=><tr key={event.job_id+':'+event.attempt_no+':'+event.status+':'+i}>
     <td>{event.occurred_at?.slice(0,16).replace('T',' ')}</td>
     <td>{event.status}</td><td>{event.attempt_no}</td><td>{event.error_code??'—'}</td>
    </tr>)}
   </tbody></table></div>
   {!history.data?.length&&<p className="gds-empty-inline">No hay intentos registrados.</p>}
  </section>
 </main>;
}

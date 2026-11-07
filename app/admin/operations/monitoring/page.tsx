import {notFound} from 'next/navigation';
import Link from 'next/link';
import LocalizedContent from '../../../components/localization/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsStaff} from '../../../../lib/operations-server';
import {operationAlerts} from '../../../../lib/operation-events.mjs';
export const dynamic='force-dynamic';
const names:Record<string,string>={invitation:'Invitaciones',team:'Equipos y licencias',progress:'Progreso',ticket:'Soporte',storage:'Archivos',webhook:'Webhooks',session:'Sesiones',registration:'Activación de cuentas',runtime:'Errores del servidor',operations:'Proceso diario',backup:'Respaldos',integrity:'Integridad',payment:'Conciliación de pagos'};
type Signal={event:string;total:number;failures:number;denied:number;last_seen:string};
export default async function MonitoringPage(){
 if(!await operationsStaff())notFound();
 const {data,error}=await createAdminSupabase().rpc('operation_monitor_snapshot');
 const rows=(data??[]) as Signal[],alerts=operationAlerts(rows);
 return <LocalizedContent><main className="wrap"><header className="gx-heading"><h1>Monitoreo de operación</h1></header><p><Link href="/admin/operations">Volver a Operación</Link></p>
 <p>Ventana móvil de 15 minutos. Se registra el resultado de cada solicitud; los permisos denegados requieren revisión y pueden ser esperados. No se guardan mensajes, correos ni archivos.</p>
 {error?<p role="alert">No se pudo consultar el monitoreo. Revisa los logs de la plataforma.</p>:<>
 <section className="card"><h2>Alertas</h2>{alerts.length?<ul>{alerts.map(a=><li key={a.event+a.kind}><strong>{names[a.event]??a.event}</strong>: {a.count} {a.kind==='denied'?'accesos denegados':'fallos'} · responsable: {a.owner}</li>)}</ul>:<p className="gds-empty-inline">Sin umbrales superados en la muestra. Esto no acredita ausencia de incidentes.</p>}</section>
 <section className="card"><h2>Solicitudes observadas</h2>{rows.length?<div style={{overflowX:'auto'}}><table><thead><tr><th scope="col">Área</th><th scope="col">Solicitudes</th><th scope="col">Fallos</th><th scope="col">Denegadas</th><th scope="col">Última señal UTC</th></tr></thead><tbody>{rows.map(r=><tr key={r.event}><th scope="row">{names[r.event]??r.event}</th><td>{r.total}</td><td>{r.failures}</td><td>{r.denied}</td><td>{r.last_seen}</td></tr>)}</tbody></table></div>:<p className="gds-empty-inline">Aún no hay señales en esta ventana.</p>}</section></>}
 <section className="card"><h2>Respuesta a incidentes</h2><ol><li>Identificar área, hora UTC y correlación en los logs; no copiar datos personales.</li><li>Ingeniería revisa fallos repetidos, Seguridad revisa denegaciones y Finanzas revisa divergencias.</li><li>Verificar permisos y estado del proveedor antes de reintentar. Conservar la evidencia y revertir el cambio si procede.</li><li>Registrar resolución y comprobar recuperación en una nueva ventana.</li></ol><p>Umbrales: 5 fallos o 10 denegaciones por área en 15 minutos; 1 fallo para respaldo, integridad o conciliación. Retención de eventos: 30 días. Los fallos del monitor se conservan en logs de Vercel.</p><p>Se observan fallos del acceso web, auditoría de Auth, copias privadas y conciliación de cantidades. Si se desactiva la auditoría de Auth, su fuente deja de aportar eventos. La ausencia de eventos no acredita ausencia de incidentes. No se envían alertas externas automáticas.</p></section>
 </main></LocalizedContent>;
}

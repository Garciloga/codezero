import LocalizedContent from '../../../components/localization/server';
import Link from 'next/link';
import {notFound, redirect} from 'next/navigation';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase, requireAdmin} from '../../../../lib/admin';
import {supportModuleLabel} from '../../../../lib/support-modules.mjs';
import {planSupportAlerts} from '../../../../lib/support-alert-dispatch.mjs';
import {
  SUPPORT_PRIORITIES, SUPPORT_STATUSES,
  summarizeSupportTickets, buildSupportEscalations
} from '../../../../lib/support-operations-report.mjs';

export const dynamic = 'force-dynamic';
const sandboxEnabled = () => process.env.CODEZERO_ENVIRONMENT === 'sandbox'
  && process.env.GARCILOGA_SUPPORT_OPERATOR_DESK === '1';
const statusLabel: Record<string,string> = {
  open: 'Abierto', in_progress: 'En atención', waiting_user: 'Esperando al cliente',
  resolved: 'Resuelto', closed: 'Cerrado'
};
const priorityLabel: Record<string,string> = {
  low: 'Baja', normal: 'Normal', high: 'Alta', urgent: 'Urgente'
};
const escalationLabel: Record<string,string> = {
  response_overdue: 'Primera respuesta vencida',
  resolution_overdue: 'Resolución vencida',
  urgent_unassigned: 'Urgente sin agente',
  response_at_risk: 'Primera respuesta por vencer',
  resolution_at_risk: 'Resolución por vencer'
};
const hours = (v:number|null) => v === null ? 'Sin observaciones' : `${v.toFixed(2)} h`;
const stamp = (v:string) => new Date(v).toLocaleString('es-MX', {timeZone:'America/Mexico_City'});

export default async function SupportOperationsReport() {
  if (!sandboxEnabled()) notFound();
  const supabase = await createServerSupabase();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect('/login');
  try {await requireAdmin(user.id);} catch {notFound();}

  // Platform staff only. Not a delegated multi-tenant report; no customer PII is selected.
  const {data, error, count} = await createAdminSupabase().from('support_tickets')
    .select('id,status,priority,affected_module,assigned_to,created_at,first_response_at,first_response_due_at,resolved_at,resolution_due_at', {count:'exact'})
    .order('created_at',{ascending:false}).limit(500);
  if (error) return <LocalizedContent><main className="wrap"><div role="alert" className="card notice-error">
    No se pudo consultar el reporte. Comprueba que el contrato de soporte avanzado está instalado en un entorno aislado.
  </div></main></LocalizedContent>;
  const now = new Date().toISOString();
  const summary = summarizeSupportTickets(data ?? [], now);
  const alerts = buildSupportEscalations(data ?? [], now);
  const alertPreview = planSupportAlerts(alerts);
  const modules = Object.entries(summary.byModule).sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
  const partial = (count ?? 0) > summary.sampleSize;
  return <LocalizedContent><main className="wrap">
    <div className="nav"><div>
      <span className="pill">SANDBOX · SOLO LECTURA</span>
      <h1>Operaciones y SLA de soporte</h1>
      <p className="muted">Indicadores sobre tickets existentes, sin contactar a clientes ni modificar incidencias.</p>
    </div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><Link className="btn secondary" href="/admin/support/reports/export">Descargar reporte CSV</Link>{process.env.CODEZERO_ENVIRONMENT==='sandbox' && process.env.GARCILOGA_SUPPORT_EVIDENCE_JOURNAL==='1' && <Link className="btn secondary" href="/api/admin/support/evidence-review">Diagnóstico de evidencias (solo lectura)</Link>}{process.env.CODEZERO_ENVIRONMENT==='sandbox' && process.env.GARCILOGA_SUPPORT_EVIDENCE_VERIFY==='1' && process.env.GARCILOGA_SUPPORT_EVIDENCE_JOURNAL==='1' && <Link className="btn secondary" href="/api/admin/support/evidence-review/verify">Verificar metadatos (solo lectura)</Link>}{process.env.CODEZERO_ENVIRONMENT==='sandbox' && process.env.GARCILOGA_SUPPORT_EVIDENCE_JOURNAL==='1' && process.env.GARCILOGA_SUPPORT_EVIDENCE_PAGES==='1' && <Link className="btn secondary" href="/api/admin/support/evidence-review/pages">Revisión de evidencias por páginas</Link>}<Link className="btn secondary" href="/admin/support">Volver a la bandeja</Link></div></div>

    <section className="card" style={{marginTop:18}}>
      <h2>Alcance de la muestra</h2>
      <p>Tickets analizados: <strong>{summary.sampleSize}</strong> de {count ?? 'total no disponible'}.</p>
      {partial && <p role="status">Muestra limitada a los 500 tickets más recientes. Los indicadores no representan el total histórico.</p>}
      {summary.excludedRows > 0 && <p role="alert">{summary.excludedRows} registros excluidos por datos inválidos.</p>}
      <p className="muted">Los plazos SLA actuales son objetivos internos por prioridad y en horas naturales. No constituyen un compromiso contractual con clientes.</p>
    </section>

    <section className="card" style={{marginTop:18}}>
      <h2>Indicadores operativos</h2>
      <div className="grid grid3">
        <div><h3>En atención</h3><p>{summary.active} tickets activos</p></div>
        <div><h3>Sin asignar</h3><p>{summary.unassignedActive} tickets activos</p></div>
        <div><h3>Primera respuesta</h3><p>{hours(summary.averageResponseHours)} · {summary.responseObserved} observaciones</p></div>
        <div><h3>Tiempo de resolución</h3><p>{hours(summary.averageResolutionHours)} · {summary.resolutionObserved} observaciones</p></div>
        <div><h3>Primera respuesta vencida</h3><p>{summary.responseOverdueOpen} activas · {summary.responseLate} históricas respondidas tarde</p></div>
        <div><h3>Resolución vencida</h3><p>{summary.resolutionOverdueOpen} activas · {summary.resolutionLate} históricas resueltas tarde</p></div>
      </div>
    </section>

    <section className="card" style={{marginTop:18}}>
      <h2>Casos por estado y prioridad</h2>
      <div className="grid grid2">
        <div><h3>Estados</h3><ul>{SUPPORT_STATUSES.map(status=><li key={status}>
          {statusLabel[status] ?? status}: {summary.byStatus[status] ?? 0}</li>)}</ul></div>
        <div><h3>Prioridades</h3><ul>{SUPPORT_PRIORITIES.map(priority=><li key={priority}>
          {priorityLabel[priority] ?? priority}: {summary.byPriority[priority] ?? 0}</li>)}</ul></div>
      </div>
    </section>

    <section className="card" style={{marginTop:18}}>
      <h2>Módulos afectados</h2>
      {modules.length ? <ul>{modules.map(([module,count])=><li key={module}>{supportModuleLabel(module)}: {count}</li>)}</ul>
        : <p className="muted">No hay tickets en esta muestra.</p>}
    </section>

    <section className="card" style={{marginTop:18}}>
      <h2>Escalamientos sugeridos ({summary.escalationCandidates})</h2>
      <p className="muted">Detección determinista y consultiva. No se generan notificaciones, cambios de prioridad, reasignaciones ni eventos persistidos. Los adaptadores futuros deberán autorizar y deduplicar por clave estable.</p>
      <p className="muted">Vista previa del contrato de alertas: {alertPreview.length} eventos sin datos personales, límite de 100 por lote. No se enviaron ni almacenaron.</p>
      {alerts.length === 0 ? <p>No hay alertas operativas en esta muestra.</p> : <ul>
        {alerts.slice(0,25).map(a=><li key={a.dedupeKey}>
          <Link href={`/admin/support/${a.ticketId}`}>Ticket #{a.ticketId}</Link> · {escalationLabel[a.kind]}
          {' · '}{priorityLabel[a.priority] ?? a.priority} · referencia: {stamp(a.dueAt)}
        </li>)}
      </ul>}
      {alerts.length > 25 && <p className="muted">Se muestran los primeros 25 resultados priorizados.</p>}
    </section>
  </main></LocalizedContent>;
}

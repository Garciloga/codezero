import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {Activity,ArrowLeft,ClipboardCheck,ShieldCheck} from 'lucide-react';
import '../../crm/crm-premium.css';
import '../../crm/crm-owner-premium.css';
import '../../crm/crm-pro.css';
import LocalizedContent from '../../../components/localization/server';
import {getServerUser} from '../../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../../lib/admin';
import {supportSession} from '../../../../lib/support-session';
import {operationsEnabled} from '../../../../lib/operations-feature';
import {previewNaraCustomerSuccess} from '../../../../lib/nara/customer-success-preflight';

export const dynamic='force-dynamic';

type CustomerSchemaReadiness={
 schema_ready:boolean;checks_total:number;checks_passed:number;unmet:string[];
 scope:string;real_customer_certified:false;live_payment_certified:false;cron_execution_certified:false;
};
type MonitorRun={
 id:string;local_day:string;shard_index:number;shard_count:number;
 account_total:number;status:'running'|'completed'|'partial';
 attempt_count:number;scanned:number;created:number;existing:number;
 skipped:number;errors:number;started_at:string;completed_at:string|null;
 lease_expires_at:string;
};
const asDate=(value:string)=>new Intl.DateTimeFormat('es-MX',{
 timeZone:'America/Mexico_City',year:'numeric',month:'short',day:'numeric',
 hour:'2-digit',minute:'2-digit',
}).format(new Date(value));
const enabled=()=>process.env.GARCILOGA_NARA_CS_AUTOPILOT_ENABLED==='1'&&
 process.env.GARCILOGA_NARA_CS_INTERNAL_DRAFTS_ENABLED==='1';

export default async function NaraCustomerSuccessMonitor({
 searchParams,
}:{searchParams:Promise<{diagnostico?:string}>}){
 if(!operationsEnabled())notFound();
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 if(await supportSession())notFound();
 let role='';
 try{role=(await requireAdmin(user.id)).role;}catch{notFound();}
 if(role!=='owner')notFound();

 const admin=createAdminSupabase();
 const [runResult,schemaResult]=await Promise.all([
  admin.from('crm_customer_success_monitor_runs')
   .select('id,local_day,shard_index,shard_count,account_total,status,attempt_count,scanned,created,existing,skipped,errors,started_at,completed_at,lease_expires_at')
   .order('started_at',{ascending:false}).limit(31),
  admin.rpc('crm_customer360_schema_readiness'),
 ]);
 const {data,error}=runResult;
 const historyUnavailable=Boolean(error);
 const schema=(schemaResult.error?null:schemaResult.data) as CustomerSchemaReadiness|null;
 const {count:linkedCustomers,error:linkedError}=await admin.from('crm_accounts')
  .select('id',{count:'exact',head:true}).eq('stage','won').not('organization_id','is',null);
 const verifiedCustomerCount=linkedError?null:linkedCustomers;
 const incomplete=(data?.length??0)>30;
 const runs=(data??[]).slice(0,30) as MonitorRun[];
 const last=runs[0]??null;
 const active=enabled();
 const {diagnostico}=await searchParams;
 let preflight:Awaited<ReturnType<typeof previewNaraCustomerSuccess>>|null=null;
 let preflightFailed=false;
 if(diagnostico==='1'){
  try{preflight=await previewNaraCustomerSuccess(admin,new Date());}
  catch{preflightFailed=true;}
 }

 return <LocalizedContent><main className="wrap crm-x crm-owner-ui">
  <header className="crm-head crm-head-pro">
   <div className="gx-heading">
    <p className="gx-eyebrow">Garciloga · Harkat · solo propietario</p>
    <h1>Nara Customer Success · Monitor interno</h1>
    <p className="crm-sub">Ejecuciones verificables y sugerencias internas. No es un panel de envíos ni de cobros.</p>
   </div>
   <Link className="btn secondary" href="/admin/direccion/clientes"><ArrowLeft size={16}/> Volver a clientes</Link>
  </header>
  <section className="crm-card">
   <div className="crm-section-title"><ShieldCheck size={20} aria-hidden="true"/><h2>Estado de autonomía interna</h2></div>
   <div className="crm-kpis crm-kpis-main">
    <article className="crm-kpi"><span>Creación automática de borradores</span><b>{active?'Habilitada':'Desactivada'}</b><small>Requiere ambos interruptores y autorización segura del cron</small></article>
    <article className="crm-kpi"><span>Última ejecución registrada</span><b>{last?asDate(last.started_at):'Sin ejecuciones'}</b><small>Hora de Ciudad de México</small></article>
    <article className="crm-kpi"><span>Estado del último intento</span><b>{last?.status==='completed'?'Completado':last?.status==='partial'?'Parcial':last?.status==='running'?'En ejecución o sin constancia de cierre':'Sin evidencia'}</b><small>No se infiere éxito por la ausencia de errores</small></article>
    <article className="crm-kpi"><span>Sugerencias creadas en último intento</span><b>{last?.status==='running'?'Sin cierre':last?.created??'—'}</b><small>Solo borradores; no implica clientes contactados</small></article>
   </div>
   <p className="crm-muted">El cron está programado diariamente a las 07:45, horario de Ciudad de México, pero permanece desactivado salvo configuración explícita. Revisa la fecha, el estado y los intentos antes de dar por verificada su ejecución real. Un build READY no certifica que el cron se ejecutó.</p>
   <p className="crm-muted">No se habilitan envíos, suscripciones, cambios de clientes ni gastos. Los registros solo guardan contadores y fechas, no contenido privado de clientes.</p>
  </section>
  <section className="crm-card" id="esquema-customer360" aria-label="Validación de esquema y permisos">
   <div className="crm-section-title"><ShieldCheck size={20} aria-hidden="true"/><h2>Preparación técnica de Customer 360°</h2></div>
   <div className="crm-kpis crm-kpis-main">
    <article className="crm-kpi"><span>Esquema y permisos de seguridad</span><b>{schema?.schema_ready===true?'Conforme':schema?'Incompleto':'Sin verificación'}</b><small>{schema?schema.checks_passed+' de '+schema.checks_total+' comprobaciones aprobadas':'La función de diagnóstico falta o no responde'}</small></article>
    <article className="crm-kpi"><span>Historial de ejecuciones</span><b>{historyUnavailable?'No disponible':'Consultable'}</b><small>Un historial accesible no confirma que el cron se haya ejecutado</small></article>
   </div>
   {schema&&schema.unmet.length>0&&<div role="alert">
    <b>Requisitos que faltan</b>
    <ul>{schema.unmet.map(item=><li key={item}><code>{item}</code></li>)}</ul>
   </div>}
   {!schema&&<p role="alert">No se pudo verificar el esquema. Puede faltar la migración de diagnóstico o alguno de sus permisos; no debe considerarse listo para publicar.</p>}
   <p className="crm-muted">Se comprueban tablas privadas, RLS, permisos del servicio y funciones de Customer Success. Un resultado conforme acredita únicamente la estructura y sus autorizaciones, no la primera ejecución del cron, clientes reales ni pagos auténticos de Stripe.</p>
  </section>
  <section className="crm-card" id="certificacion-nara" aria-label="Certificación operativa de Customer Success">
   <div className="crm-section-title"><ShieldCheck size={20} aria-hidden="true"/><h2>Condiciones de certificación operativa</h2></div>
   <div className="crm-kpis crm-kpis-main">
    <article className="crm-kpi"><span>Clientes reales vinculados</span><b>{verifiedCustomerCount===null?'Sin verificación':verifiedCustomerCount}</b><small>{verifiedCustomerCount===null?'No se pudo consultar el dato':verifiedCustomerCount===0?'Sin clientes ganados vinculados':'Cuentas ganadas con organización asociada'}</small></article>
    <article className="crm-kpi"><span>Monitor con clientes</span><b>{last?.status==='completed'&&last.scanned>0&&last.errors===0?'Ejecución registrada':'Pendiente'}</b><small>Exige una constancia finalizada con cuentas inspeccionadas y cero errores</small></article>
    <article className="crm-kpi"><span>Diagnóstico de cuenta</span><b>{preflight?.inspected&&preflight.sourceErrors===0?'Muestra revisada':'Pendiente'}</b><small>El diagnóstico de solo lectura no sustituye una ejecución autenticada</small></article>
    <article className="crm-kpi"><span>Operación automática</span><b>{active?'Configurada':'Desactivada'}</b><small>La activación no implica que el cron haya corrido</small></article>
   </div>
   {verifiedCustomerCount===0&&<p role="status">No hay clientes ganados con organización vinculada. La plataforma no debe considerarse certificada con clientes reales todavía.</p>}
   <p className="crm-muted">Estos indicadores son comprobaciones de preparación, no una certificación global de Garciloga. Las pruebas de aislamiento entre empresas se ejecutan en QA mediante transacciones reversibles; su resultado no se convierte automáticamente en evidencia productiva. Faltan pruebas autenticadas de distintos roles, clientes reales y conciliación financiera Live.</p>
  </section>
  <section className="crm-card" id="diagnostico-nara">
   <div className="crm-section-title"><ClipboardCheck size={20} aria-hidden="true"/><h2>Diagnóstico previo sin escritura</h2></div>
   <p>Este análisis permite verificar las recomendaciones del grupo diario actual, incluso con el cron desactivado. <strong>No crea borradores, no consume la constancia del cron ni cambia datos de clientes.</strong></p>
   <p><Link className="btn secondary" href="/admin/direccion/customer-success-monitor?diagnostico=1">Ejecutar diagnóstico de solo lectura</Link></p>
   {preflightFailed&&<p role="alert">No fue posible completar el diagnóstico. Las fuentes internas deben revisarse; no se considera una prueba aprobada.</p>}
   {preflight&&<div>
    <div className="crm-kpis crm-kpis-main">
     <article className="crm-kpi"><span>Cuentas elegibles</span><b>{preflight.eligibleAccounts}</b><small>Prospectos ganados vinculados a organizaciones</small></article>
     <article className="crm-kpi"><span>Cuentas inspeccionadas</span><b>{preflight.inspected}</b><small>Máximo {preflight.maxAccounts} por diagnóstico</small></article>
     <article className="crm-kpi"><span>Sugerencias posibles</span><b>{preflight.suggestedDrafts}</b><small>Solo calculadas, no guardadas</small></article>
     <article className="crm-kpi"><span>Errores de fuente</span><b>{preflight.sourceErrors}</b><small>{preflight.partial?'Diagnóstico parcial':'Sin errores observados en la muestra'}</small></article>
    </div>
    <p className="crm-muted" role="status">Diagnóstico realizado: {asDate(preflight.observedAt)}. Grupo {preflight.shardIndex+1} de {preflight.shardCount}. Las cifras reflejan exclusivamente la muestra examinada; no acreditan ejecución del cron.</p>
    {preflight.noCustomerAccounts?<p>Actualmente no hay cuentas ganadas vinculadas a una organización. No es posible certificar seguimiento sobre clientes reales.</p>:
     <ul className="crm-list">{preflight.items.map(item=><li key={item.id}>
      <b><Link href={'/admin/direccion/clientes/'+item.id}>{item.name}</Link></b>
      {' · '}{item.status==='source_unavailable'?'No se pudieron verificar todas las fuentes':
       item.status==='nothing_to_suggest'?'Sin prioridades verificables para esta cuenta':
       item.suggestions.length+' prioridad(es) detectada(s)'}
      {item.suggestions.length>0&&<p className="crm-muted">{item.suggestions.map(s=>s.title).join(' · ')}</p>}
     </li>)}</ul>}
    <p className="crm-muted">La simulación no guarda los resultados, no activa tareas y no contacta empresas. Úsala antes de habilitar el monitor diario y en pruebas de aislamiento entre distintas organizaciones.</p>
   </div>}
  </section>
  <section className="crm-card">
   <div className="crm-section-title"><Activity size={20} aria-hidden="true"/><h2>Historial verificable</h2></div>
   {historyUnavailable?<p role="alert">No se pudo consultar el historial de ejecuciones. La ausencia de resultados no demuestra que no existan registros.</p>:
   runs.length===0?<p>Sin ejecuciones registradas. No se ha certificado una ejecución real del monitor.</p>:
   <ul className="crm-list">{runs.map(run=><li key={run.id}>
    <b>{run.local_day} · Grupo {run.shard_index+1} de {run.shard_count}</b>
    {' · '}{run.status==='completed'?'Completado':run.status==='partial'?'Parcial, requiere revisión':'En ejecución o pendiente de cierre'}
    <p className="crm-muted">Intentos: {run.attempt_count} · Cuentas revisadas: {run.scanned} · Borradores nuevos: {run.created} · Duplicados evitados: {run.existing} · Sin sugerencias: {run.skipped} · Errores: {run.errors}.</p>
    <p className="crm-muted">Iniciado: {asDate(run.started_at)} · {run.completed_at?'Finalizado: '+asDate(run.completed_at):
     'Sin cierre registrado; el vencimiento del bloqueo es '+asDate(run.lease_expires_at)}.</p>
   </li>)}</ul>}
   {incomplete&&<p className="crm-muted">Solo se muestran las 30 ejecuciones más recientes.</p>}
   <p className="crm-muted">Un intento parcial se puede volver a ejecutar sin duplicar sugerencias del mismo mes. Los intentos completos no se repiten para el mismo día y grupo. La constancia certifica únicamente la operación interna de la ruta autenticada, no el origen exacto del disparador ni un contacto enviado al cliente.</p>
  </section>
  <section className="crm-card">
   <div className="crm-section-title"><ClipboardCheck size={20} aria-hidden="true"/><h2>Límites y siguientes validaciones</h2></div>
   <p>Máximo de seis cuentas empresariales y dos borradores por cuenta y día. Se reutilizan las fuentes verificadas de adopción, soporte, contrato y satisfacción del cliente; ninguna sugerencia se activa sobre servicios externos.</p>
   <p>Para certificación completa faltan la primera ejecución autenticada y una revisión con cuentas reales de diferentes organizaciones. La ausencia de ejecuciones no debe presentarse como monitor operativo.</p>
  </section>
 </main></LocalizedContent>;
}

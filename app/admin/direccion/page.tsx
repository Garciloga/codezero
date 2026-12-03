import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {createAdminSupabase,requireAdmin} from '../../../lib/admin';
import {getServerUser} from '../../../lib/supabase-server';
import {supportSession} from '../../../lib/support-session';
import {financeEnabled} from '../../../lib/finance-access';
import {operationsEnabled} from '../../../lib/operations-feature';
import {workspaceSandboxEnabled} from '../../../lib/workspace-sandbox';
import {
  OWNER_STAGES,OWNER_STAGE_LABELS,formatOwnerMxn,
  summarizeOwnerCrm,summarizeOwnerLedger,
  type OwnerDeal,type OwnerLedgerEntry,
} from '../../../lib/owner-command';
import LocalizedContent from '../../components/localization/server';
import {Button} from '../../ui';
import styles from './direction-dashboard.module.css';

export const dynamic='force-dynamic';

export default async function Direccion(){
  // This route is an owner-only company command center, never a tenant dashboard.
  const {data:{user}}=await getServerUser();
  if(!user)redirect('/login');
  if(await supportSession())notFound();
  let role:string;
  try{role=(await requireAdmin(user.id)).role;}catch{notFound();}
  if(role!=='owner')notFound();
  const commercialOn=operationsEnabled(),financialOn=financeEnabled();
  const admin=createAdminSupabase();
  const today=new Intl.DateTimeFormat('sv-SE',{
    timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit',
  }).format(new Date());
  const month=today.slice(0,7),[year,m]=month.split('-').map(Number);
  const end=new Date(Date.UTC(year,m,1)).toISOString().slice(0,10);

  const [crm,ledger,sync]=await Promise.all([
    commercialOn?admin.from('crm_accounts')
      .select('id,name,stage,expected_mxn_cents,next_step,next_step_at,updated_at')
      .order('updated_at',{ascending:false}).limit(1001):Promise.resolve(null),
    financialOn?admin.from('finance_entries')
      .select('kind,amount_net,status')
      .gte('operation_date',month+'-01').lt('operation_date',end)
      .limit(1001):Promise.resolve(null),
    financialOn?admin.from('finance_stripe_sync_runs')
      .select('state,finished_at').order('started_at',{ascending:false})
      .limit(1):Promise.resolve(null),
  ]);

  const commercialReady=commercialOn&&crm!==null&&!crm.error;
  const financialReady=financialOn&&ledger!==null&&!ledger.error;
  const commercialPartial=commercialReady&&(crm?.data?.length??0)>1000;
  const financialPartial=financialReady&&(ledger?.data?.length??0)>1000;
  const deals=((crm?.data??[]).slice(0,1000)) as OwnerDeal[];
  const entries=((ledger?.data??[]).slice(0,1000)) as OwnerLedgerEntry[];
  const commercial=summarizeOwnerCrm(deals);
  const financial=summarizeOwnerLedger(entries);
  const latestSync=(sync?.data??[])[0]??null;
  const show=(ok:boolean,partial:boolean,text:string)=>ok&&!partial?text:'—';

  return <LocalizedContent><main className={`wrap admin-workspace ${styles.page}`}>
    <div className={`nav ${styles.heading}`}>
      <div className="gx-heading">
        <p className="gx-eyebrow">Solo propietario · Garciloga</p><h1>Dirección general</h1>
        <p className="muted">Harkat y finanzas conectados por indicadores, sin confundir oportunidades con ingresos ni el libro con el dinero disponible.</p>
      </div>
      <div className={styles.actions}>
        {workspaceSandboxEnabled()&&<Button variant="secondary" href="/admin/direccion/cotizaciones">Cotizaciones modulares · QA</Button>}
        <Button variant="secondary" href="/admin">Administración</Button>
      </div>
    </div>
    {(!commercialReady||!financialReady||commercialPartial||financialPartial)&&<section className={`card ${styles.notice}`} role="status">
      <b>Calidad de información</b>
      <p className="muted">
        {!commercialReady?'Harkat no disponible o desactivado. ':''}
        {!financialReady?'Finanzas no disponible o desactivado. ':''}
        {commercialPartial?'Se alcanzó el límite de 1,000 oportunidades: indicadores comerciales parciales. ':''}
        {financialPartial?'Se alcanzó el límite de 1,000 movimientos: indicadores financieros parciales. ':''}
        Ningún total parcial se presenta como definitivo.
      </p>
    </section>}
    <section aria-label="Resumen comercial y financiero" className={`grid grid4 ${styles.metrics}`}>
      <article className="card"><div className="muted">Oportunidades activas</div>
        <div className="stat">{show(commercialReady,commercialPartial,String(commercial.active))}</div>
        <small className="muted">Prospectos hasta propuesta</small>
      </article>
      <article className="card"><div className="muted">Pronóstico ponderado</div>
        <div className="stat">{show(commercialReady,commercialPartial,formatOwnerMxn(commercial.weightedCents))}</div>
        <small className="muted">MXN estimados · NO es ingreso</small>
      </article>
      <article className="card"><div className="muted">Ingresos registrados · {month}</div>
        <div className="stat">{show(financialReady,financialPartial,formatOwnerMxn(financial.incomeCents))}</div>
        <small className="muted">Libro confirmado · antes de IVA</small>
      </article>
      <article className="card"><div className="muted">Gastos registrados · {month}</div>
        <div className="stat">{show(financialReady,financialPartial,formatOwnerMxn(financial.expenseCents))}</div>
        <small className="muted">Libro confirmado · antes de IVA</small>
      </article>
    </section>
    <section className={`grid grid2 ${styles.mainGrid}`}>
      <article className={`card ${styles.panel}`}>
        <h2>Actividad comercial</h2>
        <p className="muted">Abre cada etapa para dar seguimiento a las oportunidades.</p>
        {commercialReady&&!commercialPartial?<div className={styles.stageGrid}>
          {OWNER_STAGES.map(stage=><div key={stage} className={styles.stageCard}>
            <span className="muted">{OWNER_STAGE_LABELS[stage]}</span>
            <div className="stat">{commercial.byStage[stage]}</div>
            <Button variant="ghost" size="sm" href={`/admin/crm?stage=${stage}`}>Ver etapa</Button>
          </div>)}
        </div>:<p role="status">Sin datos comerciales completos.</p>}
        <p className="muted">Cierres: {show(commercialReady,commercialPartial,String(commercial.won))} · Tasa de cierre: {commercialReady&&!commercialPartial&&commercial.winRate!==null?Math.round(commercial.winRate*100)+'%':'—'}</p>
        {commercialOn&&<Button variant="secondary" href="/admin/crm">Abrir Harkat</Button>}
      </article>
      <article className={`card ${styles.panel}`}>
        <h2>Control financiero</h2>
        <div className="muted">Resultado registrado del mes (ingresos − gastos, antes de IVA)</div>
        <div className="stat">{show(financialReady,financialPartial,formatOwnerMxn(financial.marginCents))}</div>
        <p className="muted">No equivale a saldo bancario, MRR, flujo de caja ni utilidad fiscal. Los cobros Stripe se concilian por separado para evitar duplicidades.</p>
        {financialReady&&<p className="muted">Movimientos confirmados consultados: {financial.entriesCount}</p>}
        {financialOn&&<div className={styles.actions}>
          <Button variant="secondary" href="/internal/finance">Libro y facturas</Button>
          <Button variant="secondary" href="/internal/finance/finops">Proveedores</Button>
          <Button variant="secondary" href="/internal/finance/stripe">Stripe</Button>
          <Button variant="secondary" href="/internal/finance/alerts">Alertas</Button>
          <Button href="/admin/direccion/finanzas">Compromisos y renovaciones</Button>
        </div>}
        <p className="muted">Última conciliación: {sync?.error?'no disponible':latestSync?String(latestSync.state)+' · '+(latestSync.finished_at?new Date(latestSync.finished_at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):'sin finalizar'):'sin registros'}</p>
      </article>
    </section>
    <section className={`card ${styles.panel}`}>
      <h2>Seguimientos comerciales vencidos</h2>
      <p className="muted">Acciones de venta más urgentes. No incluye oportunidades cerradas.</p>
      {!commercialReady||commercialPartial?<p>Información incompleta.</p>:
       !commercial.overdue.length?<p>Sin seguimientos vencidos.</p>:
       <div className={styles.tableScroll} role="region" aria-label="Seguimientos comerciales vencidos" tabIndex={0}><table><thead><tr><th scope="col">Empresa</th><th scope="col">Próxima acción</th><th scope="col">Fecha vencida</th></tr></thead>
        <tbody>{commercial.overdue.slice(0,10).map(d=><tr key={d.id}>
          <td><Link href={'/admin/direccion/clientes/'+d.id}>{d.name}</Link></td><td>{d.next_step||'Definir siguiente paso'}</td>
          <td>{d.next_step_at?.slice(0,10)}</td>
        </tr>)}</tbody></table></div>}
      {commercialReady&&!commercialPartial&&commercial.overdue.length>10&&<p className="muted">Mostrando los diez más antiguos. Abre Harkat para revisar todos.</p>}
    </section>
    <section className={`card ${styles.panel}`}>
      <h2>Siguientes integraciones</h2>
      <p>La versión inicial usa datos existentes sin crear cargos ni modificar Stripe. La siguiente fase añadirá ficha 360°, presupuestos y rentabilidad por suscripción, con fuentes conciliadas y controles de acceso específicos.</p>
    </section>
  </main></LocalizedContent>;
}

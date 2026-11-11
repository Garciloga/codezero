import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../lib/admin';
import {operationsStaff} from '../../../lib/operations-server';
import {supportSession} from '../../../lib/support-session';
import {financeEnabled} from '../../../lib/finance-access';
import {CRM_STAGES,CRM_MAIN_FLOW,CRM_ALTERNATE_STAGES,CRM_STAGE_LABELS,CRM_SOURCES,CRM_SOURCE_LABELS,CRM_LOST_LABELS,crmPipeline,formatMxn} from '../../../lib/crm';
import {CRM_VIEWS,CRM_VIEW_LABELS,CRM_SEGMENTS,CRM_SEGMENT_LABELS,parseCrmView,crmSegment,filterCrmRows,crmTasks,serviceHealth,ledgerTaxes,type Contract,type TalentSub,type LedgerRow} from '../../../lib/crm-workspace';
import {ALERT_LABELS,type AlertKind} from '../../../lib/retention-alerts';
import LocalizedContent from '../../components/localization/server';
import {operationsEnabled as talentOperationsEnabled} from '../../../lib/talent/operations/workspace';
import {Target, CircleDollarSign, Percent, CalendarClock, UsersRound, TrendingUp, BriefcaseBusiness, CircleX, ClipboardList, Funnel, Tag, ShieldCheck, ReceiptText, ArrowUpRight, CalendarDays} from 'lucide-react';
import ProspectStageForm from './prospect-stage-form';
import {loadCrmAccountActivities} from '../../../lib/crm-account-activities';
import {loadCrmAccountPage} from '../../../lib/crm-account-page';
import {loadCrmOverview,loadCrmReferenceNames} from '../../../lib/crm-overview';
import {loadCrmCompanyPage,loadCrmCompanyServices} from '../../../lib/crm-company-page';
import {loadCrmCompanyDeals} from '../../../lib/crm-company-deals';
import './crm-premium.css';
import './crm-owner-premium.css';
import './crm-pro.css';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Gestión comercial',robots:{index:false,follow:false}};
type Activity={id:string;account_id:string;kind:string;body:string|null;created_at:string};
type Params={result?:string;stage?:string;view?:string;q?:string;source?:string;segment?:string;account?:string;archivo?:string;pagina?:string;tareas?:string;empresas_pagina?:string;reintento_actividad?:string};
const date=(iso:string|null|undefined)=>iso?new Intl.DateTimeFormat('es-MX',{day:'2-digit',month:'short',year:'numeric',timeZone:'America/Mexico_City'}).format(new Date(iso)):'—';
const KIND:Record<string,string>={created:'Alta',note:'Seguimiento',stage_change:'Cambio de etapa',alert:'Alerta'};
const SUB:Record<string,string>={trialing:'En prueba',active:'Activa',past_due:'Pago vencido',canceled:'Cancelada',paused:'En pausa'};
const BUCKET={vencida:'Vencida',hoy:'Hoy',semana:'Próximos 7 días',despues:'Más adelante'} as const;
const safe=async<T,>(p:PromiseLike<{data:T[]|null;error:unknown}>)=>{const r=await p;return r.error?null:(r.data??[]);};
const CRM_PAGE_SIZE=50;

/** CRM-01 · CRM-02 · RET-05: private owner/admin CRM workspace (platform staff only, service-role reads, RLS denies clients). */
export default async function CrmPage({searchParams}:{searchParams:Promise<Params>}){
 const staff=await operationsStaff();if(!staff)notFound();
 if(await supportSession())notFound();
 const isOwner=staff.profile.role==='owner';
 const sp=await searchParams,{result}=sp,view=parseCrmView(sp.view),admin=createAdminSupabase();
 const talentOn=talentOperationsEnabled(),financeOn=isOwner&&financeEnabled();
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Mexico_City'}).format(new Date()),month=today.slice(0,7);
 const [y,m]=month.split('-').map(Number),monthEnd=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
 const now=new Date();
 const overviewView=['resumen','pipeline','actividad'].includes(view);
 const overviewPromise=overviewView?loadCrmOverview(admin,view,sp.tareas,now):Promise.resolve(null);
 const accountPagePromise=view==='cuentas'?loadCrmAccountPage(admin,sp):Promise.resolve(null);
 const accountActivitiesPromise=view==='cuentas'?accountPagePromise.then(page=>page?.selected?loadCrmAccountActivities(admin,page.selected.id):null):Promise.resolve(null);
 const needsAlerts=view==='resumen'||view==='actividad';
 const needsServices=['resumen','servicios'].includes(view);
 const [overview,accountPage,companyPage,accountActivities,alerts,companies,recentActivities,baseContracts,baseSubs,ledger,talentCases]=await Promise.all([
  overviewPromise,
  accountPagePromise,
  view==='empresas'?loadCrmCompanyPage(admin,sp.empresas_pagina):Promise.resolve(null),
  accountActivitiesPromise,
  needsAlerts?admin.from('retention_alerts').select('id,kind,severity,organization_id,user_id,crm_account_id,detail,created_at').is('resolved_at',null).order('created_at',{ascending:false}).limit(100):Promise.resolve({data:[],error:null}),
  (view==='pipeline'||view==='empresas')?Promise.resolve({data:[],error:null}):admin.from('organizations').select('id,name,active,created_at').order('name'),
  view==='actividad'?safe<Activity>(admin.from('crm_activities').select('id,account_id,kind,body,created_at').order('created_at',{ascending:false}).limit(40)):Promise.resolve(null),
  needsServices?safe<Contract>(admin.from('organization_contracts').select('organization_id,plan_name,seat_limit,valid_until,active')):Promise.resolve(null),
  needsServices&&talentOn?safe<TalentSub>(admin.from('talent_subscriptions').select('organization_id,plan,status,current_period_end')):Promise.resolve(null),
  view==='resumen'&&financeOn?safe<LedgerRow>(admin.from('finance_entries').select('kind,amount_net,iva_amount,withheld_isr,withheld_iva,status').gte('operation_date',month+'-01').lt('operation_date',monthEnd).limit(1001)):Promise.resolve(null),
  view==='resumen'&&isOwner?safe<{id:string;status:string;organization_id:string}>(admin.from('talent_employer_requests').select('id,status,organization_id').limit(501)):Promise.resolve(null),
 ]);
 if(alerts.error||companies.error)throw Error('CRM_DATA_UNAVAILABLE');
 const activities=view==='cuentas'?accountActivities:recentActivities;
 const rows=accountPage?.rows??[],archivedIds=new Set(accountPage?.archived_ids??[]);
 const archiveView=sp.archivo==='archivadas'?'archivadas':'activas';
 const activeRows=rows.filter(x=>!archivedIds.has(x.id)),archivedRows=rows.filter(x=>archivedIds.has(x.id));
 const pipeline=overview?.pipeline??crmPipeline(activeRows,now),orgs=companyPage?.rows??companies.data??[];
 const pipelineCards=overview?.cards??activeRows;
 const referenceNames=await loadCrmReferenceNames(admin,needsAlerts?[...(alerts.data??[]).filter(a=>!a.organization_id).map(a=>a.crm_account_id),...(activities??[]).map(a=>a.account_id)]:[]);
 const [companyDeals,companyServices]=await Promise.all([
  loadCrmCompanyDeals(admin,view==='empresas'?orgs.map(o=>o.id):[]),
  view==='empresas'?loadCrmCompanyServices(admin,orgs.map(o=>o.id),talentOn):Promise.resolve(null)
 ]);
 const contracts=companyServices?companyServices.contracts:baseContracts,subs=companyServices?companyServices.subs:baseSubs;
 const companyName=(id:string|null)=>orgs.find(c=>c.id===id)?.name??null;
 const accountName=(id:string)=>referenceNames.get(id)??rows.find(r=>r.id===id)?.name??'Oportunidad';
 const target=(a:{organization_id:string|null;user_id:string|null;crm_account_id:string|null})=>a.organization_id?companyName(a.organization_id)??'Compañía':a.crm_account_id?accountName(a.crm_account_id):'Alumno de pago';
 const health=serviceHealth(contracts??[],subs??[]);
 const ledgerPartial=(ledger?.length??0)>1000,taxes=ledger?ledgerTaxes(ledger.slice(0,1000)):null;
 const tasks=overview?.tasks??crmTasks(activeRows,now);
 const overdueTaskCount=overview?.overdue_task_count??tasks.filter(t=>t.bucket==='vencida').length;
 const taskCount=overview?.task_count??tasks.length,taskPage=overview?.task_page??1;
 const taskPages=Math.max(1,Math.ceil(taskCount/50));
 const segCount=overview?.segments??Object.fromEntries(CRM_SEGMENTS.map(s=>[s,activeRows.filter(r=>crmSegment(r.stage)===s).length])) as Record<string,number>;
 const filtered=filterCrmRows(archiveView==='archivadas'?archivedRows:activeRows,{q:sp.q,stage:sp.stage,source:sp.source,segment:sp.segment});
 const filteredCount=accountPage?.total??filtered.length;
 const activeCount=accountPage?.active_count??activeRows.length,archivedCount=accountPage?.archived_count??archivedRows.length;
 const totalPages=Math.max(1,Math.ceil(filteredCount/CRM_PAGE_SIZE));
 const requestedPage=Number(sp.pagina??'1');
 const pageNumber=accountPage?.page??(Number.isSafeInteger(requestedPage)&&requestedPage>0?Math.min(requestedPage,totalPages):1);
 const displayed=accountPage?.rows??filtered.slice((pageNumber-1)*CRM_PAGE_SIZE,pageNumber*CRM_PAGE_SIZE);
 const selected=accountPage?.selected??rows.find(r=>r.id===sp.account)??null;
 const activeOpen=CRM_STAGES.filter(s=>s!=='won'&&s!=='lost'),maxStage=Math.max(1,...activeOpen.map(s=>pipeline.byStage[s].count));
 const href=(p:Partial<Params>)=>{const u=new URLSearchParams();for(const [k,v] of Object.entries({view,archivo:sp.archivo,...p}))if(v)u.set(k,v);return '/admin/crm?'+u.toString();};
 const detailHref=(id:string)=>href({view:'cuentas',account:id,pagina:sp.pagina,q:sp.q,stage:sp.stage,source:sp.source,segment:sp.segment})+'#detalle';
 const retryActivityHref=(id:string)=>{const requested=Number(sp.reintento_actividad??'0');const next=Number.isSafeInteger(requested)&&requested>=0&&requested<1000000?requested+1:1;return detailHref(id).replace('#detalle',`&reintento_actividad=${next}#detalle`);};
 const pageHref=(page:number)=>href({view:'cuentas',archivo:archiveView,pagina:String(page),q:sp.q,stage:sp.stage,source:sp.source,segment:sp.segment,account:undefined});
 const contractOf=(org:string)=>(contracts??[]).find(c=>c.organization_id===org);
 const subOf=(org:string)=>(subs??[]).find(s=>s.organization_id===org);
 const stagePill=(s:string)=><span className={'crm-pill crm-stage-'+s}>{CRM_STAGE_LABELS[s as keyof typeof CRM_STAGE_LABELS]??s}</span>;

 return <LocalizedContent><main className="wrap crm-x crm-owner-ui">
  <header className="crm-head crm-head-pro">
   <div className="gx-heading"><p className="gx-eyebrow">{isOwner?'Privado · Propietario':'Privado · Administración autorizada'}</p><h1>Harkat</h1>
    <p className="crm-sub">Gestión comercial de Garciloga: prospectos, oportunidades, clientes, empresas y servicios contratados en un solo lugar. Los importes del pipeline son estimaciones, nunca cobros.</p></div>
   <div className="crm-head-actions">
    <Link prefetch={false} className="btn" href="/admin/crm?view=cuentas#nuevo-prospecto">Nuevo prospecto</Link>
    <details className="crm-access"><summary className="btn secondary">Accesos</summary>
     <nav className="crm-links" aria-label="Accesos relacionados">
      <p className="crm-access-group">Comercial</p>
      {isOwner&&<Link prefetch={false} href="/admin/crm/comunicaciones">Centro de comunicaciones</Link>}
      {isOwner&&<Link prefetch={false} href="/admin/crm/comunicaciones/idiomas">Audiencias · Países e idiomas</Link>}
      {isOwner&&<Link prefetch={false} href="/admin/nara-sales">Nara Sales · Prospectos</Link>}<Link prefetch={false} href="/admin/crm/solicitudes">Solicitudes de prospectos</Link>{isOwner&&<Link prefetch={false} href="/admin/crm/circuito">Circuito comercial</Link>}
      {(isOwner||talentOn)&&<p className="crm-access-group">Talent y headhunting</p>}
      {isOwner&&<Link prefetch={false} href="/admin/crm/headhunting">Centro de Headhunting</Link>}{isOwner&&<Link prefetch={false} href="/admin/crm/evaluaciones">Evaluaciones</Link>}
      {talentOn&&<Link prefetch={false} href="/talent/operaciones">Talent · Harkat</Link>}{isOwner&&<Link prefetch={false} href="/admin/crm/talent">Solicitudes Talent</Link>}{isOwner&&process.env.TALENT_ON_DEMAND_ENABLED==='1'&&<Link prefetch={false} href="/admin/talent/on-demand">Talent On Demand</Link>}
      <p className="crm-access-group">Administración</p>
      <Link prefetch={false} href="/admin">Administración</Link><Link prefetch={false} href="/admin/operations">Operación</Link><Link prefetch={false} href="/admin/beta">Beta cerrada</Link>{isOwner&&<Link prefetch={false} href="/admin/direccion">Dirección</Link>}
     </nav>
    </details>
   </div>
  </header>
  {result&&<p role="status" className={'crm-flash '+(['saved','archived','restored','existing'].includes(result)?'ok':'bad')}>
    {result==='saved'?'Cambios guardados.':result==='archived'?'Prospecto archivado. Conservamos su identidad para evitar registros duplicados.':result==='restored'?'Prospecto restaurado.':result==='existing'?'Ya existía este prospecto: abrimos su expediente sin crear otro.':result==='archived_match'?'Prospecto ya archivado: no se creó una copia ni se reactivó.':result==='invalid'?'Revisa los datos: nombre, correo, teléfono, importe y fecha.':'No se pudo guardar. Revisa la etapa y tus permisos.'}</p>}
  <nav className="crm-tabs" aria-label="Vistas de Harkat">{CRM_VIEWS.map(v=><Link prefetch={false} key={v} href={'/admin/crm?view='+v} aria-current={v===view?'page':undefined}>{CRM_VIEW_LABELS[v]}</Link>)}</nav>

  {view==='resumen'&&<>
   <div className="crm-today-grid">
    <section className="crm-card crm-today" aria-labelledby="crm-today-title">
     <div className="crm-section-title"><CalendarClock size={20} aria-hidden="true"/><h2 id="crm-today-title">Hoy</h2></div>
     {pipeline.overdue>0||(alerts.data?.length??0)>0?<ul className="crm-attention">
      {pipeline.overdue>0&&<li className="warn"><Link prefetch={false} href="/admin/crm?view=actividad"><b>{pipeline.overdue}</b> {pipeline.overdue===1?'seguimiento vencido':'seguimientos vencidos'}<ArrowUpRight size={16} aria-hidden="true"/></Link></li>}
      {(alerts.data??[]).slice(0,4).map(a=><li key={a.id}><span className={'crm-dot '+a.severity}/><span><b>{ALERT_LABELS[a.kind as AlertKind]}</b> · <span translate="no">{target(a)}</span></span></li>)}
     </ul>:<p className="gds-empty-inline">Todo al día: sin seguimientos vencidos ni alertas abiertas.</p>}
     <p className="crm-card-foot"><Link prefetch={false} href="/admin/crm?view=actividad">Gestionar alertas y actividad</Link></p>
    </section>
    <section className="crm-card" aria-labelledby="crm-tasks-title">
     <div className="crm-section-title"><ClipboardList size={20} aria-hidden="true"/><h2 id="crm-tasks-title">Próximas tareas</h2></div>
     {tasks.length?<ul className="crm-list">{tasks.slice(0,6).map(t=><li key={t.id}><span className={'crm-pill b-'+t.bucket}>{BUCKET[t.bucket]}</span> <Link prefetch={false} href={detailHref(t.id)} translate="no">{t.name}</Link> · {t.next_step||'Definir siguiente paso'}</li>)}</ul>:<p className="gds-empty-inline">Sin tareas programadas.</p>}
    </section>
   </div>

   <section className="crm-kpis crm-kpis-main" aria-label="Indicadores comerciales">
    <article className="crm-kpi"><div className="crm-kpi-header"><span className="crm-kpi-icon"><Target size={18} aria-hidden="true"/></span><span>Pronóstico ponderado</span></div><b>{formatMxn(pipeline.weightedCents)}</b><small>Estimación mensual, no ingreso</small></article>
    <article className="crm-kpi"><div className="crm-kpi-header"><span className="crm-kpi-icon"><CircleDollarSign size={18} aria-hidden="true"/></span><span>Ventas cerradas este mes</span></div><b>{formatMxn(pipeline.wonThisMonthCents)}</b><small>Valor esperado registrado</small></article>
    <article className="crm-kpi"><div className="crm-kpi-header"><span className="crm-kpi-icon"><Percent size={18} aria-hidden="true"/></span><span>Tasa de cierre</span></div><b>{pipeline.winRate==null?'—':Math.round(pipeline.winRate*100)+' %'}</b><small>{pipeline.byStage.won.count} ganadas · {pipeline.byStage.lost.count} perdidas</small></article>
    <article className="crm-kpi"><div className="crm-kpi-header"><span className="crm-kpi-icon"><TrendingUp size={18} aria-hidden="true"/></span><span>Oportunidades abiertas</span></div><b>{activeOpen.reduce((n,s)=>n+pipeline.byStage[s].count,0)}</b><small>{formatMxn(activeOpen.reduce((n,s)=>n+pipeline.byStage[s].cents,0))} estimados</small></article>
   </section>
   <nav className="crm-segments" aria-label="Cartera comercial">
    {CRM_SEGMENTS.map(s=>{
     const SegmentIcon=s==='prospectos'?UsersRound:s==='oportunidades'?TrendingUp:s==='clientes'?BriefcaseBusiness:CircleX;
     return <Link prefetch={false} key={s} data-segment={s} href={href({view:'cuentas',segment:s})}><SegmentIcon size={16} aria-hidden="true"/><span>{CRM_SEGMENT_LABELS[s]}</span><b>{segCount[s]}</b></Link>;
    })}
   </nav>

   <section className="crm-card" aria-labelledby="crm-funnel-title">
    <div className="crm-section-head"><div className="crm-section-title"><Funnel size={20} aria-hidden="true"/><h2 id="crm-funnel-title">Embudo activo</h2></div><Link prefetch={false} href="/admin/crm?view=pipeline">Abrir pipeline</Link></div>
    <ol className="crm-funnel">{activeOpen.map(s=><li key={s} style={{'--h':Math.max(4,Math.round(pipeline.byStage[s].count/maxStage*100))+'%'} as import('react').CSSProperties}><span className="crm-funnel-bar" aria-hidden="true"><i/></span><b>{pipeline.byStage[s].count}</b><span className="crm-funnel-label">{CRM_STAGE_LABELS[s]}</span><small>{formatMxn(pipeline.byStage[s].cents)}</small></li>)}</ol>
   </section>

   <div className="crm-cols">
    <section className="crm-card"><div className="crm-section-head"><div className="crm-section-title"><CalendarDays size={20} aria-hidden="true"/><h2>Servicios y renovaciones</h2></div><Link prefetch={false} href="/admin/crm?view=servicios">Ver servicios</Link></div>
     {contracts==null?<p className="crm-muted">Contratos no disponibles en este entorno.</p>:<dl className="crm-dl">
      <div><dt>Contratos vigentes</dt><dd>{health.activeContracts}</dd></div><div><dt>Asientos contratados</dt><dd>{health.contractedSeats}</dd></div>
      <div><dt>Renuevan en 60 días</dt><dd>{health.renewals.length}</dd></div><div><dt>Vencidos sin renovar</dt><dd>{health.expired.length}</dd></div>
      {subs&&<><div><dt>Talent activas</dt><dd>{health.subStatus.active}</dd></div><div><dt>Talent canceladas</dt><dd>{health.cancellations}</dd></div><div><dt>Talent pago vencido</dt><dd>{health.subStatus.past_due}</dd></div></>}
     </dl>}
    </section>
    {isOwner&&<section className="crm-card"><h2>Ingresos e impuestos del mes <small className="crm-muted">({month})</small></h2>
     {!financeOn||taxes==null?<p className="crm-muted">Finanzas desactivadas o no disponibles. No se muestran cifras.</p>:ledgerPartial?<p className="crm-muted">Más de 1,000 movimientos: se omite el total para no mostrar cifras parciales. Consulta Finanzas.</p>:<dl className="crm-dl">
      <div><dt>Ingresos confirmados (neto)</dt><dd>{formatMxn(taxes.incomeCents)}</dd></div><div><dt>Gastos confirmados (neto)</dt><dd>{formatMxn(taxes.expenseCents)}</dd></div>
      <div><dt>Margen contable</dt><dd>{formatMxn(taxes.marginCents)}</dd></div><div><dt>IVA trasladado</dt><dd>{formatMxn(taxes.ivaChargedCents)}</dd></div>
      <div><dt>IVA de gastos</dt><dd>{formatMxn(taxes.ivaPaidCents)}</dd></div><div><dt>Retenciones registradas</dt><dd>{formatMxn(taxes.withheldCents)}</dd></div>
     </dl>}
     <p className="crm-muted crm-card-foot">Lectura del libro contable ({taxes?.count??0} movimientos confirmados). No es saldo bancario, depósito de Stripe ni declaración fiscal. <Link prefetch={false} href="/admin/direccion/finanzas">Abrir finanzas</Link></p></section>}
   </div>
   {isOwner&&<section className="crm-card crm-talent-banner" aria-label="Garciloga Talent · Headhunting empresarial">
    <div className="crm-talent-icon" aria-hidden="true"><UsersRound size={29} strokeWidth={1.9}/></div>
    <div className="crm-talent-copy">
     <h2>Garciloga Talent · Headhunting empresarial</h2>
     <p>Servicios de búsqueda, evaluación y presentación privada de talento especializado.</p>
     {talentCases==null?<p>La integración de Talent aún no está disponible en este entorno.</p>:
      talentCases.length>500?<p>Más de 500 expedientes, abre la cartera para obtener cifras completas.</p>:
      <p className="crm-talent-stats"><strong>{talentCases.filter(x=>['approved','in_progress','shortlist_ready'].includes(x.status)).length}</strong> servicios activos ·
       <strong> {talentCases.filter(x=>x.status==='requested').length}</strong> por cotizar ·
       <strong> {talentCases.filter(x=>x.status==='completed').length}</strong> concluidos.</p>}
    </div>
    <nav className="crm-talent-actions" aria-label="Operaciones de Garciloga Talent">
     <Link prefetch={false} href="/admin/crm/talent"><ClipboardList size={17} aria-hidden="true"/>Solicitudes</Link>
     <Link prefetch={false} href="/admin/crm/talent/operaciones"><Funnel size={17} aria-hidden="true"/>Embudo</Link>
     <Link prefetch={false} href="/admin/crm/talent/operaciones"><Tag size={17} aria-hidden="true"/>Ofertas</Link>
     <Link prefetch={false} href="/admin/crm/talent/operaciones"><ShieldCheck size={17} aria-hidden="true"/>Garantías</Link>
     <Link prefetch={false} href="/admin/crm/talent/operaciones"><ReceiptText size={17} aria-hidden="true"/>Facturación</Link>
    </nav>
    <p className="crm-talent-note">Las cotizaciones son previsiones, no cobros. Los ingresos confirmados se registran en Finanzas cuando Stripe los concilia.</p>
   </section>}
  </>}

  {view==='pipeline'&&<section className="crm-card"><h2>Pipeline comercial</h2>
   <p className="crm-muted">Valores mensuales estimados por etapa. Abre una oportunidad para moverla o registrar seguimiento.</p>
   <div className="crm-board">{CRM_STAGES.map(s=><div key={s} className="crm-col">
    <header><h3>{CRM_STAGE_LABELS[s]}</h3><span>{pipeline.byStage[s].count}</span></header><small className="crm-muted">{formatMxn(pipeline.byStage[s].cents)} estimados</small>
    {pipelineCards.filter(a=>a.stage===s).slice(0,12).map(a=><Link prefetch={false} key={a.id} className="crm-deal" href={detailHref(a.id)}>
     <b translate="no">{a.name}</b><span>{formatMxn(a.expected_mxn_cents)} · {a.expected_seats??'—'} asientos</span>
     {a.next_step_at&&s!=='won'&&s!=='lost'&&<small className={Date.parse(a.next_step_at)<Date.now()?'late':''}>Próximo: {date(a.next_step_at)}</small>}</Link>)}
    {pipeline.byStage[s].count>12&&<Link prefetch={false} href={href({view:'cuentas',stage:s})}>Ver {pipeline.byStage[s].count-12} más</Link>}
   </div>)}</div></section>}

  {view==='cuentas'&&<>
   <section className="crm-card"><h2>Prospectos, oportunidades y clientes</h2>
    <nav className="crm-tabs" aria-label="Archivo de prospectos">
     <Link prefetch={false} href={href({view:'cuentas',archivo:'activas',account:undefined})} aria-current={archiveView==='activas'?'page':undefined}>Activos ({activeCount})</Link>
     <Link prefetch={false} href={href({view:'cuentas',archivo:'archivadas',account:undefined})} aria-current={archiveView==='archivadas'?'page':undefined}>Archivados ({archivedCount})</Link>
    </nav>
    <div className="crm-links"><a href={'/api/admin/crm/accounts/export?archivo='+archiveView}>Descargar esta vista (CSV)</a><a href="/api/admin/crm/accounts/export?archivo=todas">Descargar toda la cartera (CSV)</a></div>
    <p className="crm-muted">El archivo es reversible. Nara, Apollo y las altas manuales deben consultar el mismo expediente; archivar no cambia la etapa comercial ni autoriza envíos.</p>
    <form method="get" action="/admin/crm" className="crm-filters" role="search"><input type="hidden" name="view" value="cuentas"/><input type="hidden" name="archivo" value={archiveView}/>
     <label>Buscar<input name="q" type="search" defaultValue={sp.q??''} maxLength={120} placeholder="Nombre, contacto, correo o teléfono"/></label>
     <label>Segmento<select name="segment" defaultValue={sp.segment??''}><option value="">Todos</option>{CRM_SEGMENTS.map(s=><option key={s} value={s}>{CRM_SEGMENT_LABELS[s]}</option>)}</select></label>
     <label>Etapa<select name="stage" defaultValue={sp.stage??''}><option value="">Todas</option>{CRM_STAGES.map(s=><option key={s} value={s}>{CRM_STAGE_LABELS[s]}</option>)}</select></label>
     <label>Origen<select name="source" defaultValue={sp.source??''}><option value="">Todos</option>{CRM_SOURCES.map(s=><option key={s} value={s}>{CRM_SOURCE_LABELS[s]}</option>)}</select></label>
     <div className="crm-actions"><button className="btn">Filtrar</button><Link prefetch={false} className="btn secondary" href="/admin/crm?view=cuentas">Limpiar</Link></div>
    </form>
    <p className="crm-muted" role="status">{filteredCount} de {archiveView==='archivadas'?archivedCount:activeCount} registros {archiveView==='archivadas'?'archivados':'activos'} · Mostrando {filteredCount?(pageNumber-1)*CRM_PAGE_SIZE+1:0}–{Math.min(pageNumber*CRM_PAGE_SIZE,filteredCount)} de {filteredCount} resultados</p>
    <div className="crm-table-wrap"><table className="crm-table"><thead><tr><th>Cuenta</th><th>Segmento</th><th>Etapa</th><th>Origen</th><th className="num">Valor mensual</th><th className="num">Asientos</th><th>Próximo paso</th>{isOwner&&<th>Archivo</th>}</tr></thead>
     <tbody>{displayed.map(r=><tr key={r.id} id={'account-'+r.id} aria-selected={selected?.id===r.id||undefined}>
      <td data-label="Cuenta"><Link prefetch={false} href={detailHref(r.id)} translate="no"><b>{r.name}</b></Link>{r.crm_contacts[0]?.email&&<small translate="no">{r.crm_contacts[0].email}</small>}</td>
      <td data-label="Segmento">{CRM_SEGMENT_LABELS[crmSegment(r.stage)]}</td><td data-label="Etapa">{stagePill(r.stage)}</td>
      <td data-label="Origen">{CRM_SOURCE_LABELS[r.source as keyof typeof CRM_SOURCE_LABELS]??r.source}</td>
      <td data-label="Valor mensual" className="num">{formatMxn(r.expected_mxn_cents)}</td><td data-label="Asientos" className="num">{r.expected_seats??'—'}</td>
      <td data-label="Próximo paso">{r.next_step??'—'}{r.next_step_at&&<small className={r.stage!=='won'&&r.stage!=='lost'&&Date.parse(r.next_step_at)<Date.now()?'late':''}>{date(r.next_step_at)}</small>}</td>
      {isOwner&&<td data-label="Archivo">
       {r.stage==='won'&&!archivedIds.has(r.id)?<small>Cliente activo</small>:<form action="/api/admin/crm" method="post">
        <input type="hidden" name="action" value={archivedIds.has(r.id)?'restore_account':'archive_account'}/>
        <input type="hidden" name="account_id" value={r.id}/>
        <button type="submit" className="btn secondary">{archivedIds.has(r.id)?'Restaurar':'Archivar'}</button>
       </form>}
      </td>}</tr>)}
     {!filteredCount&&<tr><td colSpan={isOwner?8:7} className="crm-muted">Sin resultados con estos filtros.</td></tr>}</tbody></table></div>
     {totalPages>1&&<nav className="crm-links" aria-label="Páginas de prospectos y clientes">
      {pageNumber>1&&<Link prefetch={false} className="btn secondary" href={pageHref(pageNumber-1)}>Anterior</Link>}
      <span>Página {pageNumber} de {totalPages}</span>
      {pageNumber<totalPages&&<Link prefetch={false} className="btn secondary" href={pageHref(pageNumber+1)}>Siguiente</Link>}
     </nav>}
   </section>
   {selected&&<section className="crm-card crm-detail" id="detalle" aria-label={'Detalle de '+selected.name}>
    <header className="crm-detail-head"><div><h2 translate="no">{selected.name}</h2><p>{stagePill(selected.stage)} · {CRM_SOURCE_LABELS[selected.source as keyof typeof CRM_SOURCE_LABELS]??selected.source}{selected.organization_id&&<> · Cliente: <span translate="no">{companyName(selected.organization_id)}</span></>}</p></div>
     {isOwner&&<p><Link className="btn secondary" href={'/admin/direccion/clientes/'+selected.id}>Abrir ficha 360°</Link></p>}</header>
    <dl className="crm-dl"><div><dt>Valor mensual estimado</dt><dd>{formatMxn(selected.expected_mxn_cents)}</dd></div><div><dt>Asientos estimados</dt><dd>{selected.expected_seats??'—'}</dd></div>
     <div><dt>Próximo paso</dt><dd>{selected.next_step??'—'} {selected.next_step_at&&<small>({date(selected.next_step_at)})</small>}</dd></div><div><dt>Actualizado</dt><dd>{date(selected.updated_at)}</dd></div>
     {selected.lost_reason&&<div><dt>Motivo de pérdida</dt><dd>{CRM_LOST_LABELS[selected.lost_reason as keyof typeof CRM_LOST_LABELS]}</dd></div>}</dl>
    <nav aria-label="Flujo comercial"><ol className="crm-lifecycle">{[...CRM_MAIN_FLOW,...CRM_ALTERNATE_STAGES].map(stage=><li key={stage} aria-current={selected.stage===stage?'step':undefined} className={stage==='nurture'||stage==='on_hold'||stage==='lost'?'alternate':undefined}>{CRM_STAGE_LABELS[stage]}</li>)}</ol></nav>
     <h3>Contactos</h3>{selected.crm_contacts.length?selected.crm_contacts.map((c,i)=><p key={i} translate="no">{[c.full_name,c.email,c.phone].filter(Boolean).join(' · ')}</p>):<p className="crm-muted">Sin contactos registrados.</p>}
    <h3>Actividad reciente</h3>{activities==null?<p className="crm-muted" role="status">Actividad no disponible. <Link prefetch={false} href={retryActivityHref(selected.id)}>Reintentar actividad</Link></p>:activities.length?<>
     <ol className="crm-timeline">{activities.map(a=><li key={a.id}><time>{date(a.created_at)}</time><b>{KIND[a.kind]??a.kind}</b>{a.body&&<span>{a.body}</span>}</li>)}</ol>
     <p className="crm-muted">Hasta 40 eventos recientes de esta cuenta. La ficha 360° muestra el historial completo.</p>
    </>:<p className="crm-muted">Sin actividad registrada para esta cuenta.</p>}
    <div className="crm-cols">
     {selected.stage!=='won'&&<ProspectStageForm accountId={selected.id} currentStage={selected.stage} organizations={orgs}/>}
      {selected.stage!=='won'&&selected.stage!=='lost'&&<form action="/api/admin/crm" method="post" className="crm-form"><h3>Registrar seguimiento</h3><input type="hidden" name="action" value="note"/><input type="hidden" name="account_id" value={selected.id}/>
      <label>Nota de seguimiento<input name="body" maxLength={2000}/></label><label>Nuevo próximo paso<input name="next_step" maxLength={300}/></label><label>Fecha<input name="next_step_at" type="date"/></label><button className="btn secondary">Registrar seguimiento</button></form>}
    </div>
   </section>}
   <section className="crm-card" id="nuevo-prospecto"><h2>Nuevo prospecto</h2><form action="/api/admin/crm" method="post" className="crm-form grid2"><input type="hidden" name="action" value="create"/>
    <label>Empresa o persona<input name="name" required minLength={2} maxLength={160}/></label>
    <label>Origen<select name="source" defaultValue="web">{CRM_SOURCES.map(s=><option key={s} value={s}>{CRM_SOURCE_LABELS[s]}</option>)}</select></label>
    <label>Contacto<input name="contact_name" maxLength={120}/></label><label>Correo<input name="contact_email" type="email" maxLength={200}/></label>
    <label>Teléfono<input name="contact_phone" maxLength={20}/></label><label>Asientos estimados<input name="expected_seats" type="number" min={1} max={100000}/></label>
    <label>Valor mensual estimado (MXN)<input name="expected_mxn" inputMode="decimal" maxLength={12}/></label><label>Próximo paso<input name="next_step" maxLength={300}/></label>
    <label>Fecha del próximo paso<input name="next_step_at" type="date"/></label><div><button className="btn">Guardar prospecto</button></div>
   </form></section>
  </>}

  {view==='empresas'&&<section className="crm-card"><h2>Empresas</h2>
   <p className="crm-muted">Compañías registradas en la plataforma con su contrato, suscripción Talent y oportunidad vinculada.</p>
   <div className="crm-table-wrap"><table className="crm-table"><thead><tr><th>Empresa</th><th>Estado</th><th>Contrato</th><th className="num">Asientos</th><th>Vigencia</th>{subs&&<th>Talent</th>}<th>Oportunidad</th></tr></thead>
    <tbody>{orgs.map(o=>{const k=contractOf(o.id),t=subOf(o.id),deal=companyDeals.get(o.id);return <tr key={o.id}>
     <td data-label="Empresa" translate="no"><b>{o.name}</b><small>Alta {date(o.created_at)}</small></td><td data-label="Estado">{o.active?'Activa':'Inactiva'}</td>
     <td data-label="Contrato">{k?k.plan_name+(k.active?'':' (inactivo)'):'Sin contrato'}</td><td data-label="Asientos" className="num">{k?.seat_limit??'—'}</td><td data-label="Vigencia">{date(k?.valid_until)}</td>
     {subs&&<td data-label="Talent">{t?`${t.plan} · ${SUB[t.status]??t.status}`:'—'}</td>}
     <td data-label="Oportunidad">{deal?<Link prefetch={false} href={detailHref(deal.id)} translate="no">{deal.name}</Link>:'—'}</td></tr>;})}
    {!orgs.length&&<tr><td colSpan={7} className="crm-muted">Sin empresas registradas.</td></tr>}</tbody></table></div>
   {companyPage&&<>
    <p className="crm-muted" role="status">Mostrando {companyPage.total?(companyPage.page-1)*50+1:0}–{Math.min(companyPage.page*50,companyPage.total)} de {companyPage.total} empresas.</p>
    {companyPage.total>50&&<nav className="crm-links" aria-label="Páginas de empresas">
     {companyPage.page>1&&<Link prefetch={false} className="btn secondary" href={href({view:'empresas',empresas_pagina:String(companyPage.page-1)})}>Anterior</Link>}
     <span>Página {companyPage.page} de {Math.max(1,Math.ceil(companyPage.total/50))}</span>
     {companyPage.page*50<companyPage.total&&<Link prefetch={false} className="btn secondary" href={href({view:'empresas',empresas_pagina:String(companyPage.page+1)})}>Siguiente</Link>}
    </nav>}
   </>}
   <p><Link prefetch={false} href="/admin/companies">Administrar empresas</Link></p></section>}

  {view==='servicios'&&<>
   <section className="crm-kpis" aria-label="Servicios contratados">
    <article className="crm-kpi"><span>Contratos vigentes</span><b>{contracts==null?'—':health.activeContracts}</b><small>{health.contractedSeats} asientos</small></article>
    <article className={'crm-kpi'+(health.renewals.length?' warn':'')}><span>Renovaciones en 60 días</span><b>{contracts==null?'—':health.renewals.length+health.subRenewals.length}</b><small>Contratos y Talent</small></article>
    <article className={'crm-kpi'+(health.expired.length?' warn':'')}><span>Contratos vencidos</span><b>{contracts==null?'—':health.expired.length}</b><small>Activos con fecha pasada</small></article>
    <article className="crm-kpi"><span>Cancelaciones Talent</span><b>{subs==null?'—':health.cancellations}</b><small>{subs==null?'Talent desactivado':'Estado registrado por el proveedor'}</small></article>
   </section>
   <section className="crm-card"><h2>Renovaciones próximas</h2>
    {health.renewals.length||health.subRenewals.length?<div className="crm-table-wrap"><table className="crm-table"><thead><tr><th>Empresa</th><th>Servicio</th><th>Plan</th><th>Fecha</th></tr></thead><tbody>
     {health.renewals.map(c=><tr key={'c'+c.organization_id}><td data-label="Empresa" translate="no">{companyName(c.organization_id)??'Compañía'}</td><td data-label="Servicio">Contrato de aprendizaje</td><td data-label="Plan">{c.plan_name} · {c.seat_limit} asientos</td><td data-label="Fecha">{date(c.valid_until)}</td></tr>)}
     {health.subRenewals.map(s=><tr key={'t'+s.organization_id}><td data-label="Empresa" translate="no">{companyName(s.organization_id)??'Compañía'}</td><td data-label="Servicio">Garciloga Talent</td><td data-label="Plan">{s.plan}</td><td data-label="Fecha">{date(s.current_period_end)}</td></tr>)}
    </tbody></table></div>:<p className="crm-muted">Sin renovaciones en los próximos 60 días.</p>}</section>
   {subs&&<section className="crm-card"><h2>Garciloga Talent · suscripciones</h2><dl className="crm-dl">{Object.entries(health.subStatus).map(([k,v])=><div key={k}><dt>{SUB[k]??k}</dt><dd>{v}</dd></div>)}</dl>
    <p className="crm-muted">Estados sincronizados desde el proveedor de pagos. <Link prefetch={false} href="/talent/operaciones">Abrir operaciones Talent</Link></p></section>}
   {health.expired.length>0&&<section className="crm-card"><h2>Contratos vencidos</h2><ul className="crm-list">{health.expired.map(c=><li key={c.organization_id}><span className="crm-dot critical"/><span translate="no">{companyName(c.organization_id)??'Compañía'}</span> · {c.plan_name} · venció {date(c.valid_until)}</li>)}</ul></section>}
  </>}

  {view==='actividad'&&<div className="crm-cols">
   <section className="crm-card"><h2>Tareas de seguimiento</h2>{tasks.length?<ul className="crm-list">{tasks.map(t=><li key={t.id}><span className={'crm-pill b-'+t.bucket}>{BUCKET[t.bucket]}</span> <Link prefetch={false} href={detailHref(t.id)} translate="no">{t.name}</Link> · {date(t.next_step_at)} · {t.next_step||'Definir siguiente paso'}</li>)}</ul>:<p className="crm-muted">Sin tareas programadas.</p>}
    {overdueTaskCount>0&&<p className="crm-muted">{overdueTaskCount} vencidas en toda la cartera.</p>}
    <p className="crm-muted" role="status">Mostrando {taskCount?(taskPage-1)*50+1:0}–{Math.min(taskPage*50,taskCount)} de {taskCount} tareas.</p>
    {taskPages>1&&<nav className="crm-links" aria-label="Páginas de tareas de seguimiento">
     {taskPage>1&&<Link prefetch={false} className="btn secondary" href={href({view:'actividad',tareas:String(taskPage-1)})}>Anterior</Link>}
     <span>Página {taskPage} de {taskPages}</span>
     {taskPage<taskPages&&<Link prefetch={false} className="btn secondary" href={href({view:'actividad',tareas:String(taskPage+1)})}>Siguiente</Link>}
    </nav>}</section>
   <section className="crm-card"><h2>Alertas de retención abiertas</h2>{alerts.data?.length?<ul className="crm-list">{alerts.data.map(a=><li key={a.id}><span className={'crm-dot '+a.severity}/><strong>{ALERT_LABELS[a.kind as AlertKind]}</strong> · <span translate="no">{target(a)}</span> · <span className="pill">{a.severity==='critical'?'Crítica':a.severity==='warning'?'Atención':'Informativa'}</span> <form action="/api/admin/crm" method="post" style={{display:'inline'}}><input type="hidden" name="action" value="resolve_alert"/><input type="hidden" name="alert_id" value={a.id}/><button className="btn secondary">Marcar atendida</button></form></li>)}</ul>:<p className="crm-muted">Sin alertas abiertas. El cálculo corre una vez al día.</p>}</section>
   <section className="crm-card"><h2>Actividad reciente</h2>{activities==null?<p className="crm-muted">Actividad no disponible.</p>:activities.length?<ol className="crm-timeline">{activities.map(a=><li key={a.id}><time>{date(a.created_at)}</time><b>{KIND[a.kind]??a.kind}</b> · <Link prefetch={false} href={detailHref(a.account_id)} translate="no">{accountName(a.account_id)}</Link>{a.body&&<span>{a.body}</span>}</li>)}</ol>:<p className="crm-muted">Sin actividad registrada.</p>}</section>
  </div>}
 </main></LocalizedContent>;
}

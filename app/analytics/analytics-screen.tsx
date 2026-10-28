import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {loadHomeInsights} from '../../lib/home-insights-server';
import {localeContext} from '../../lib/localization/server';
import {dashboardAvailability} from '../../lib/dashboard-availability';
import {ANALYTICS_SECTIONS,analyticsPeriod,type AnalyticsSection} from '../../lib/orbit-analytics';
import {COMPETENCIES} from '../../lib/competency-matrix';
import {loadBIReport,parseBIQuery,BIRequestError} from '../../lib/business-intelligence/source';
import type {BIReport} from '../../lib/business-intelligence/engine.mjs';
import OrbitChart from '../components/orbit-chart';
import OrbitHeatmap from '../components/orbit-heatmap';
import LocalizedContent from '../components/localization/server';
import EvidencePanel from '../inicio/evidence-panel';
import styles from '../components/orbit-surface.module.css';

export type AnalyticsQuery=Record<string,string|string[]|undefined>;
/** All scopes are resolved server-side. Platform ownership does not grant tenant analytics. */
export default async function AnalyticsScreen({section,query}:{section:AnalyticsSection;query:AnalyticsQuery}){
 const account=await accountNavigation();if(!account)redirect('/login');if(account.profile?.status!=='active')redirect('/profile');
 const {locale}=await localeContext();
 const period=analyticsPeriod(query.periodo);
 const company=typeof query.empresa==='string'?query.empresa:'';
 const org=company?account.organizations.find(o=>o.organization_id===company):null;
 if(company&&(!org||!['owner','admin'].includes(org.role)))notFound();
 const current=account.organization?.organization_id??null;
 const companies=account.organizations.filter(o=>['owner','admin'].includes(o.role));
 const title=ANALYTICS_SECTIONS.find(([key])=>key===section)![1];
 const params=new URLSearchParams({periodo:period,...(company?{empresa:company}:{}),...(typeof query.competencia==='string'?{competencia:query.competencia}:{})});
 const href=(key:string)=>'/analytics/'+key+'?'+params.toString();
 let personal:Awaited<ReturnType<typeof loadHomeInsights>>|null=null;
 let report:BIReport|null=null,unavailable:string|null=null;
 if(org){
  try{
   const biQuery=parseBIQuery({mode:'live'});
   if(period==='90')biQuery.from=new Date(Date.parse(biQuery.to+'T00:00:00Z')-89*86400000).toISOString().slice(0,10);
   report=(await loadBIReport(org.organization_id,biQuery)).report;
  }catch(error){if(!(error instanceof BIRequestError))throw error;unavailable=error.status===404?'Acceso restringido':'Los datos empresariales autorizados no están disponibles.';}
 }else{
  try{personal=await loadHomeInsights(current,'self',[{user_id:account.user.id,display_name:account.profile.full_name??'Mi progreso',learning_position_key:null}],{period,competency:typeof query.competencia==='string'&&Object.hasOwn(COMPETENCIES,query.competencia)?query.competencia:undefined});}
  catch{unavailable='No fue posible consultar la información personal.';}
 }
 const availability=dashboardAvailability(personal?.errors??['assignments','results','history','profiles','members']);
 const own=personal?.rows.find(r=>r.user_id===account.user.id);
 const cells=availability.evidence?(own?.competencies??[]).map(c=>({key:c.key,name:c.name,count:c.count,expected:c.expected,level:c.count>=3?c.level:null})):[];
 const safeProgress=availability.progress?own?.percent??null:null;
 const display=(v:number|null|undefined)=>v==null?'—':v.toLocaleString(locale);
 const corporateMetric=(key:string)=>report?.measures.find(m=>m.key===key);
 const progressMetrics=org?[
  ['Usuarios activos al corte',display(corporateMetric('daily_active_users')?.value),'No es la suma de usuarios únicos del periodo'],
  ['Eventos de actividad',display(corporateMetric('activity_events')?.value),'Eventos registrados en el periodo'],
  ['Personas activas en plantilla',display(corporateMetric('active_employees')?.value),'Al último corte disponible'],
  ['Finalización de programas','—','Sin fuente autorizada en el contrato BI actual'],
 ]:[
  ['Avance asignado',safeProgress===null?'—':safeProgress+'%','Actividades completadas / asignadas'],
  ['Actividades completadas',availability.progress?display(own?.completed):'—','Dentro de las asignaciones del periodo'],
  ['Competencias con evidencia',availability.evidence?String(cells.filter(c=>c.level!==null).length):'—','Modelo canónico; no incluye Prisma'],
  ['Actividades pendientes',availability.progress?display(own?.pending.length):'—','Pendientes observables, sin diagnóstico'],
 ];
 return <LocalizedContent><main className={'wrap '+styles.surface} style={{paddingBlock:24}}>
  <header className={styles.hero}><p className={styles.eyebrow}>GARCILOGA · ORBIT X · ANALÍTICA</p><h1>{title}</h1><p className={styles.muted}>{org?org.name:'Mi desarrollo profesional'} · Información real dentro de tu alcance autorizado.</p></header>
  <nav className={styles.tabs} aria-label="Secciones de Analítica">{ANALYTICS_SECTIONS.map(([key,label])=><Link prefetch={false} className={styles.button} key={key} href={href(key)} aria-current={key===section?'page':undefined}>{label}</Link>)}</nav>
  <form className={styles.filters} method="get">
   <label>Alcance<select name="empresa" defaultValue={company}><option value="">Mi información personal</option>{companies.map(o=><option key={o.organization_id} value={o.organization_id}>{o.name} · Empresa</option>)}</select></label>
   <label>Periodo<select name="periodo" defaultValue={period}><option value="all">Historial personal / 30 días BI</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option></select></label>
   {!org&&<label>Competencia<select name="competencia" defaultValue={typeof query.competencia==='string'?query.competencia:''}><option value="">Todas</option>{Object.entries(COMPETENCIES).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>}
   <button className={styles.button} type="submit">Aplicar filtros</button>
  </form>
  <p className={styles.muted}>{org?'BI usa días UTC cerrados y conserva su contrato de privacidad existente.':'El periodo filtra la creación de asignaciones y planes. Las competencias usan evidencia acumulada al corte; el progreso indica su estado actual.'}</p>
  {(unavailable||personal?.errors.length)?<p className={styles.notice} role="status">{unavailable??'Lectura parcial. Los indicadores afectados no están disponibles.'}</p>:null}
  {(section==='overview'||section==='participation')&&<section className={styles.metrics} aria-label="Indicadores autorizados">{progressMetrics.map(([label,value,note])=><article key={label} className={styles.metric}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>)}</section>}
  {(section==='overview'||section==='trends')&&(org?<>
   <OrbitChart title="Actividad registrada por día" unit="eventos" max={Math.max(1,...(report?.trend.map(p=>p.values.activity_events??0)??[]))} points={report?.trend.map(p=>({label:p.day,value:p.values.activity_events}))??[]}/>
   <p className={styles.notice}>La actividad diaria no equivale a aprendizaje validado, finalización ni crecimiento de competencias.</p>
  </>:<>
   <OrbitChart title="Nivel medio de competencias con evidencia al corte" unit="nivel /4" max={4} points={availability.evidence?own?.timeline.map(p=>({label:p.at.slice(0,10),value:p.level}))??[]:[]}/>
   <p className={styles.muted}>El conjunto de competencias con evidencia suficiente puede variar entre cortes. Esta serie descriptiva no calcula crecimiento comparable ni certifica competencias.</p>
  </>)}
  {(section==='heatmap'||section==='competencies')&&(org?<section className={styles.panel}><h2>Mapa de competencias por equipos</h2><p>Acceso restringido: el contrato empresarial actual solo entrega agregados de toda la organización. No se exponen cohortes, grupos pequeños ni datos individuales mediante filtros.</p><p>La matriz de equipos queda pendiente de un contrato autorizado que evite inferencias por comparación.</p></section>:<OrbitHeatmap cells={cells}/>)}
  {section==='participation'&&<section className={styles.panel}><h2>Indicadores observables</h2>{org?<p>Sin fuente autorizada de participación de aprendizaje y alertas por equipo en el contrato actual.</p>:availability.progress?<><p>{own?.overdue.length??0} actividades vencidas registradas.</p><ul>{own?.overdue.slice(0,10).map(p=><li key={p.activity_key}>{p.title} · Fecha límite: {p.due_at?.slice(0,10)}</li>)}</ul><p>Revisa plazos y necesidades de apoyo. Estos indicadores no constituyen diagnósticos sobre personas.</p></>:<p>Sin datos disponibles.</p>}</section>}
  {section==='mobility'&&<section className={styles.panel}><h2>Desarrollo hacia tu siguiente posición</h2><p>Consulta los objetivos y brechas del modelo canónico en tu mapa de carrera. La preparación estimada no es una certificación ni una decisión laboral.</p><Link prefetch={false} className={styles.button} href="/role-training/career-map">Abrir mapa de carrera →</Link><Link prefetch={false} className={styles.button} href="/competencies">Consultar evidencias →</Link></section>}
  {section==='reports'&&<section className={styles.panel}><h2>Informes y evidencia</h2>{org?<><p>El informe empresarial conserva las restricciones y exportación del servicio BI existente.</p><Link prefetch={false} className={styles.button} href={'/bi/'+org.organization_id+'?mode=live'}>Abrir informe empresarial autorizado →</Link></>:<><p>Resumen personal y evidencia académica disponible. La exportación empresarial permanece en su servicio autorizado.</p><Link prefetch={false} className={styles.button} href="/pasaporte">Abrir mi pasaporte →</Link></>}</section>}
  {section==='reports'&&personal&&<EvidencePanel data={personal} view="alumno" base={current?'/teams/'+current:''} accountKey={account.user.id} locale={locale} filters={{period}}/>}
  {section==='overview'&&<section className={styles.panel}><h2>Profundiza en tu desarrollo</h2><nav className={styles.actions}>{ANALYTICS_SECTIONS.slice(1).map(([key,label])=><Link className={styles.button} prefetch={false} key={key} href={href(key)}>{label} →</Link>)}</nav></section>}
 </main></LocalizedContent>;
}

import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {loadHomeInsights} from '../../lib/home-insights-server';
import {localeContext} from '../../lib/localization/server';
import {dashboardAvailability} from '../../lib/dashboard-availability';
import {prismaAnalyticsEnabled} from '../../lib/detroid/prisma-analytics-server';
import {ANALYTICS_SECTIONS,type AnalyticsSection} from '../../lib/orbit-analytics';
import {COMPETENCIES,DEFAULT_JOB_PROFILES} from '../../lib/competency-matrix';
import {ROLE_WORKFLOWS} from '../../lib/career-role-workflows';
import {loadBIReport,parseBIQuery,BIRequestError} from '../../lib/business-intelligence/source';
import {orbitBusinessView,type OrbitBusinessView} from '../../lib/orbit-bi-view';
import OrbitBusinessPanel from '../components/orbit-business-panel';
import {parseOrbitAnalyticsQuery,personalActivityCharts,personalMobility} from '../../lib/orbit-analytics-view';
import {positionProgram} from '../../lib/position-curriculum';
import OrbitActivityCharts from '../components/orbit-activity-charts';
import OrbitMobility from '../components/orbit-mobility';
import ReviewedComparison from '../components/reviewed-comparison';
import OrbitChart from '../components/orbit-chart';
import OrbitHeatmap from '../components/orbit-heatmap';
import LocalizedContent from '../components/localization/server';
import EvidencePanel from '../inicio/evidence-panel';
import styles from '../components/orbit-surface.module.css';
import { Select } from "../ui";

export type AnalyticsQuery=Record<string,string|string[]|undefined>;
/** All scopes are resolved server-side. Platform ownership does not grant tenant analytics. */
export default async function AnalyticsScreen({section,query}:{section:AnalyticsSection;query:AnalyticsQuery}){
 const account=await accountNavigation();if(!account)redirect('/login');if(account.profile?.status!=='active')redirect('/profile');
 const {locale}=await localeContext();
 let filters:ReturnType<typeof parseOrbitAnalyticsQuery>;
 try{filters=parseOrbitAnalyticsQuery(query);}catch{notFound();}
 const {period,company,competency,team,program}=filters;
 if(competency&&!Object.hasOwn(COMPETENCIES,competency))notFound();
 const org=company?account.organizations.find(o=>o.organization_id===company):null;
 if(company&&(!org||!['owner','admin'].includes(org.role)))notFound();
 const current=account.organization?.organization_id??null;
 const companies=account.organizations.filter(o=>['owner','admin'].includes(o.role));
 const title=ANALYTICS_SECTIONS.find(([key])=>key===section)![1];
 const params=new URLSearchParams({periodo:period,...(company?{empresa:company}:{}),...(competency?{competencia:competency}:{}),...(team?{equipo:team}:{}),...(program?{programa:program}:{})});
 const href=(key:string)=>'/analytics/'+key+'?'+params.toString();
 let personal:Awaited<ReturnType<typeof loadHomeInsights>>|null=null;
 let business:OrbitBusinessView|null=null,unavailable:string|null=null;
 if(org){
  try{
   const biQuery=parseBIQuery({mode:'live'});
   if(period==='90')biQuery.from=new Date(Date.parse(biQuery.to+'T00:00:00Z')-89*86400000).toISOString().slice(0,10);
   const report=(await loadBIReport(org.organization_id,biQuery)).report;
   business=report.bounds.from===biQuery.from&&report.bounds.to===biQuery.to?orbitBusinessView(report,org.organization_id):null;
   if(!business)unavailable='El informe no cumple el alcance o el contrato de presentación autorizado.';
  }catch(error){if(!(error instanceof BIRequestError))throw error;unavailable=error.status===404?'Acceso restringido':'Los datos empresariales autorizados no están disponibles.';}
 }else{
  try{personal=await loadHomeInsights(current,'self',[{user_id:account.user.id,display_name:account.profile.full_name??'Mi progreso',learning_position_key:null}],{period,competency:competency||undefined,team:team||undefined,program:program||undefined});}
  catch{unavailable='No fue posible consultar la información personal.';}
 }
 const availability=dashboardAvailability(personal?.errors??['assignments','results','history','profiles','members']);
 const own=personal?.rows.find(r=>r.user_id===account.user.id);
 const cells=availability.evidence?(own?.competencies??[]).map(c=>({key:c.key,name:c.name,count:c.count,expected:c.expected,level:c.count>=3?c.level:null})):[];
 const activityCharts=personalActivityCharts(own,availability.progress);
 const mobility=personalMobility(cells,availability.evidence&&!!own);
 const mobilityDestinations=DEFAULT_JOB_PROFILES.map(profile=>({key:profile.position_key,title:ROLE_WORKFLOWS[profile.position_key as keyof typeof ROLE_WORKFLOWS]?.title??profile.position_key,expected:profile.expected}));
 const safeProgress=availability.progress?own?.percent??null:null;
 const display=(v:number|null|undefined)=>v==null?'—':v.toLocaleString(locale);
 const progressMetrics=[
  ['Avance asignado',safeProgress===null?'—':safeProgress+'%','Actividades completadas / asignadas'],
  ['Actividades completadas',availability.progress?display(own?.completed):'—','Dentro de las asignaciones del periodo'],
  ['Competencias con evidencia',availability.evidence&&own?String(cells.filter(c=>c.level!==null).length):'—','Modelo canónico; no incluye Prisma'],
  ['Actividades pendientes',availability.progress?display(own?.pending.length):'—','Pendientes observables, sin diagnóstico'],
 ];
 return <LocalizedContent><main className={'wrap '+styles.surface} style={{paddingBlock:24}}>
  <header className={styles.hero}><p className={styles.eyebrow}>GARCILOGA · ORBIT X · ANALÍTICA</p><h1>{title}</h1><p className={styles.muted}>{org?org.name:'Mi desarrollo profesional'} · Información real dentro de tu alcance autorizado.</p></header>
  <nav className={styles.tabs} aria-label="Secciones de Analítica">{ANALYTICS_SECTIONS.map(([key,label])=><Link prefetch={false} className={styles.button} key={key} href={href(key)} aria-current={key===section?'page':undefined}>{label}</Link>)}</nav>
  <details className="oxp-disclosure" open={section!=='overview'}><summary>Filtros y alcance del análisis</summary>
  <form className={styles.filters} method="get" aria-label="Cambiar alcance">
   <Select label="Alcance" name="empresa" defaultValue={company} options={[{ id: "", label: "Mi información personal" }, ...companies.map((o) => ({ id: String(o.organization_id), label: String(`${o.name} · Empresa`) }))]} />
   <input type="hidden" name="periodo" value={period}/><button className={styles.button} type="submit">Cambiar alcance</button>
  </form>
  <form className={styles.filters} method="get" aria-label="Filtros del alcance actual">
   {company&&<input type="hidden" name="empresa" value={company}/>}
   <Select label="Periodo" name="periodo" defaultValue={period} options={[{ id: "all", label: "Historial personal / 30 días BI" }, { id: "30", label: "Últimos 30 días" }, { id: "90", label: "Últimos 90 días" }]} />
   {!org&&<Select label="Competencia" name="competencia" defaultValue={competency} options={[{ id: "", label: "Todas" }, ...Object.entries(COMPETENCIES).map(([key,name]) => ({ id: String(key), label: String(name) }))]} />}
   {!org&&<Select label="Mi equipo (solo mi información)" name="equipo" defaultValue={team} options={[{ id: "", label: "Todos mis equipos autorizados" }, ...(personal?.teams.map((t) => ({ id: String(t.id), label: String(t.name) })) ?? [])]} />}
   {!org&&<Select label="Puesto / programa asignado" name="programa" defaultValue={program} options={[{ id: "", label: "Mi programa asignado" }, ...(personal?.programs.map((key) => ({ id: String(key), label: String(positionProgram(key)?.title??key) })) ?? [])]} />}
   <button className={styles.button} type="submit">Aplicar filtros</button>
  </form>
  <p className={styles.muted}>{org?'BI usa días UTC cerrados y conserva su contrato de privacidad existente.':'El periodo filtra la creación de asignaciones y planes. Las competencias usan evidencia acumulada al corte; el progreso indica su estado actual.'}</p></details>
  {!org&&personal&&!own&&<p className={styles.notice} role="status">Sin información personal para los filtros seleccionados. No se amplía el alcance de la consulta.</p>}
  {(unavailable||personal?.errors.length)?<p className={styles.notice} role="status">{unavailable??'Lectura parcial. Los indicadores afectados no están disponibles.'}</p>:null}
  {org&&business&&<OrbitBusinessPanel data={business} section={section} locale={locale}/>}
  {!org&&(section==='overview'||section==='participation')&&<section className={styles.metrics} aria-label="Indicadores autorizados">{progressMetrics.map(([label,value,note])=><article key={label} className={styles.metric}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>)}</section>}
  {!org&&(section==='overview'||section==='trends')&&<>
   <OrbitChart title="Nivel medio de competencias con evidencia al corte" unit="nivel /4" max={4} points={availability.evidence?own?.timeline.map(p=>({label:p.at.slice(0,10),value:p.level}))??[]:[]}/>
   <p className={styles.muted}>El conjunto de competencias con evidencia suficiente puede variar entre cortes. Esta serie descriptiva no calcula crecimiento comparable ni certifica competencias.</p>
  </>}
  {!org&&(section==='overview'||section==='trends'||section==='participation')&&activityCharts&&<OrbitActivityCharts {...activityCharts}/>}
  {!org&&section==='trends'&&own&&<><p className={styles.notice}>La comparación a 90 días corresponde a evidencias de aprendizaje simulado revisadas por personas. No convierte el resultado numérico de un intento de Prisma en competencia validada ni demuestra impacto laboral real.</p><ReviewedComparison report={own.comparison} locale={locale} unavailable={!availability.evidence}/></>}
  {(section==='heatmap'||section==='competencies')&&(org?<section className={styles.panel}><h2>Mapa de competencias por equipos</h2><p>Acceso restringido: el contrato empresarial actual solo entrega agregados de toda la organización. No se exponen cohortes, grupos pequeños ni datos individuales mediante filtros.</p><p>La matriz de equipos queda pendiente de un contrato autorizado que evite inferencias por comparación.</p></section>:<OrbitHeatmap cells={cells}/>)}
  {section==='participation'&&<section className={styles.panel}><h2>Indicadores observables</h2>{org?<p>Sin fuente autorizada de participación de aprendizaje y alertas por equipo en el contrato actual.</p>:availability.progress&&own?<><p>{own.overdue.length} actividades vencidas registradas.</p><ul>{own?.overdue.slice(0,10).map(p=><li key={p.activity_key}>{p.title} · Fecha límite: {p.due_at?.slice(0,10)}</li>)}</ul><p>Revisa plazos y necesidades de apoyo. Estos indicadores no constituyen diagnósticos sobre personas.</p></>:<p>Sin datos disponibles.</p>}</section>}
  {section==='mobility'&&(org?<section className={styles.panel}><h2>Movilidad profesional</h2><p>El contrato empresarial no expone perfiles individuales ni permite inferir preparación laboral de personas.</p></section>:<OrbitMobility data={mobility} cells={cells} destinations={mobilityDestinations}/>)}
  {section==='reports'&&!org&&<section className={styles.panel}><h2>Informes y evidencia</h2><p>Resumen personal y evidencia académica disponible.</p><Link prefetch={false} className={styles.button} href="/pasaporte">Abrir mi pasaporte →</Link>{availability.progress&&availability.evidence&&own?<><a className={styles.button} href={"/analytics/export?"+params.toString()+"&format=csv"}>Descargar informe personal CSV →</a><a className={styles.button} href={"/analytics/export?"+params.toString()+"&format=xlsx"}>Descargar informe personal Excel →</a></>:<p>La exportación estará disponible cuando haya información personal suficiente y las fuentes puedan consultarse.</p>}</section>}
  {section==='reports'&&personal&&<EvidencePanel data={personal} view="alumno" base={current?'/teams/'+current:''} accountKey={account.user.id} locale={locale} filters={{period,team:team||undefined,program:program||undefined,competency:competency||undefined}}/>}
  {section==='overview'&&prismaAnalyticsEnabled()&&<section className={styles.panel}><h2>Analítica de competencias Prisma</h2><p className={styles.muted}>Evolución con evidencia validada, vista de equipo y vista ejecutiva según tus permisos.</p><Link prefetch={false} className={styles.button} href={'/analytics/prisma'+(org?'?empresa='+org.organization_id:'')}>Abrir analítica Prisma →</Link></section>}
  {section==='overview'&&<section className={styles.panel}><h2>Profundiza en tu desarrollo</h2><nav className={styles.actions}>{ANALYTICS_SECTIONS.slice(1).map(([key,label])=><Link className={styles.button} prefetch={false} key={key} href={href(key)}>{label} →</Link>)}</nav></section>}
 </main></LocalizedContent>;
}

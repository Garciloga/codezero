import Link from 'next/link';
import {notFound} from 'next/navigation';
import {loadMonthlyReport} from '../../../../lib/monthly-report-server';
import LocalizedContent from '../../../components/localization/server';
import { Button } from "../../../ui";
export default async function Monthly({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{month?:string;team?:string}>}){const {organizationId:org}=await params,q=await searchParams,month=q.month??new Date().toISOString().slice(0,7);let data;try{data=await loadMonthlyReport(org,month,q.team??null);}catch{notFound();}if(!data)notFound();const {report,d,teams}=data;const filters=new URLSearchParams({month,...(q.team?{team:q.team}:{})}).toString();return <LocalizedContent><main className="wrap"><header className="gx-heading"><h1>Reporte mensual</h1></header><p translate="no">{d.organization.name}</p><form method="get"><label>Mes<input name="month" type="month" required defaultValue={month}/></label><label>Equipo<select name="team" defaultValue={q.team??""}><option value="">Todos los equipos</option>{teams.map(t=><option key={t.id} value={t.id} translate="no">{t.name}</option>)}</select></label><Button type="submit">Ver reporte</Button></form><section className="card"><div className="gds-kpis"><div className="card gds-kpi"><p className="gds-kpi-label">Personas activas</p><p className="gds-kpi-value">{report.rows.length}</p></div><div className="card gds-kpi"><p className="gds-kpi-label">Actividades completadas</p><p className="gds-kpi-value">{report.completed}</p></div><div className="card gds-kpi"><p className="gds-kpi-label">Asignaciones vencidas</p><p className="gds-kpi-value">{report.overdue}</p></div><div className="card gds-kpi"><p className="gds-kpi-label">Objetivos cumplidos</p><p className="gds-kpi-value">{report.goalsMet}</p></div><div className="card gds-kpi"><p className="gds-kpi-label">Objetivos vencidos</p><p className="gds-kpi-value">{report.goalsOverdue}</p></div></div><p>Práctica revisada; no desempeño laboral real. El alcance corresponde a los miembros visibles actualmente.</p><div className="vivo-table-scroll"><table><thead><tr><th>Competencias</th><th>Nivel actual</th><th>Cambio mensual</th></tr></thead><tbody>{report.competencies.map(c=><tr key={c.key}><th scope="row">{c.name}</th><td>{c.average??'Sin evidencia suficiente'}</td><td>{c.change??'Sin evidencia suficiente'}</td></tr>)}</tbody></table></div></section><p><a className="btn secondary" href={`/teams/${org}/insights?${filters}`}>Ver acciones sugeridas con estos indicadores</a></p><p><a className="btn" href={`/api/teams/${org}/monthly?${filters}&format=pdf`}>Descargar reporte PDF</a> <a className="btn secondary" href={`/api/teams/${org}/monthly?${filters}&format=csv`}>Descargar reporte CSV</a></p></main></LocalizedContent>;}

export default async function Monthly({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{month?:string;team?:string}>}){
 const {organizationId:org}=await params;
 const q=await searchParams,month=q.month??new Date().toISOString().slice(0,7);
 let data:Awaited<ReturnType<typeof loadMonthlyReport>>;
 try{data=await loadMonthlyReport(org,month,q.team??null);}catch{notFound();}
 if(!data)notFound();
 const {report,d,teams}=data;
 const filters=new URLSearchParams({month,...(q.team?{team:q.team}:{})}).toString();
 const metrics=[
  ['Personas activas',report.rows.length],
  ['Actividades completadas',report.completed],
  ['Asignaciones vencidas',report.overdue],
  ['Objetivos cumplidos',report.goalsMet],
  ['Objetivos vencidos',report.goalsOverdue],
 ] as const;
 return <LocalizedContent><main className={`wrap ${styles.page}`}>
  <header className={styles.header}>
   <div className="gx-heading"><p className="gx-eyebrow">Seguimiento formativo · Equipo</p><h1>Reporte mensual</h1>
    <p translate="no">{d.organization.name} · {month}</p>
    <p>Práctica revisada; no desempeño laboral real. El alcance corresponde a los miembros visibles actualmente.</p>
   </div>
  </header>
  <form method="get" className={styles.filters} aria-label="Filtrar reporte mensual">
   <label>Mes<input name="month" type="month" required defaultValue={month}/></label>
   <label>Equipo<select name="team" defaultValue={q.team??''}><option value="">Todos los equipos</option>{teams.map(t=><option key={t.id} value={t.id} translate="no">{t.name}</option>)}</select></label>
   <button className={buttonClass({})} type="submit">Ver reporte</button>
  </form>
  <section className={styles.section} aria-label="Indicadores del mes">
   <h2>Resumen del mes</h2>
   <div className={styles.metrics}>{metrics.map(([label,value])=><article className={styles.metric} key={label}><p>{label}</p><strong>{value}</strong></article>)}</div>
  </section>
  <section className={styles.section} aria-labelledby="competencias-title">
   <h2 id="competencias-title">Competencias</h2>
   <div className={styles.tableScroll} role="region" aria-label="Competencias del equipo" tabIndex={0}><table><thead><tr><th scope="col">Competencia</th><th scope="col">Nivel actual</th><th scope="col">Cambio mensual</th></tr></thead><tbody>{report.competencies.map(c=><tr key={c.key}><th scope="row">{c.name}</th><td>{c.average??'Sin evidencia suficiente'}</td><td>{c.change??'Sin evidencia suficiente'}</td></tr>)}</tbody></table></div>
   {!report.competencies.length&&<p className={styles.empty}>No hay competencias con datos para este período.</p>}
  </section>
  <nav className={styles.actions} aria-label="Acciones del reporte">
   <Link className={buttonClass({variant:'secondary'})} href={`/teams/${org}/insights?${filters}`}>Ver acciones sugeridas</Link>
   <a className={buttonClass({})} href={`/api/teams/${org}/monthly?${filters}&format=pdf`}>Descargar PDF</a>
   <a className={buttonClass({variant:'secondary'})} href={`/api/teams/${org}/monthly?${filters}&format=csv`}>Descargar CSV</a>
  </nav>
 </main></LocalizedContent>;
}

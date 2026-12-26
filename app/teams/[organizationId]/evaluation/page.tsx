import {notFound} from 'next/navigation';
import {evaluationReport} from '../../../../lib/evaluation-server';
import {CHECKPOINTS,checkpointLabel} from '../../../../lib/evaluation-report';
import LocalizedContent from '../../../components/localization/server';
import {Button} from '../../../ui';
import styles from '../development-reports.module.css';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
const pct=(n:number|null)=>n==null?'—':n+' %';
/** Evaluation reports: 7/30/90-day plan per person and the post-plan team report. */
export default async function EvaluationPage({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params,report=await evaluationReport(org);if(!report)notFound();
 const {summary,plans}=report;
 return <LocalizedContent><main className={`wrap gds-app ${styles.reportPage}`}>
  <header className="gx-heading gds-app-heading-row"><div><p className="gx-eyebrow" translate="no">{report.organization.name}</p><h1>Informes de evaluación</h1></div><div className="gds-heading-actions"><Button variant="secondary" href={`/api/teams/${org}/evaluation`}>Descargar CSV</Button></div></header>
  <p className={styles.back}><Button variant="ghost" href={`/teams/${org}`}>← Volver a mi compañía</Button></p>
  <p className="muted">El plan de cada persona empieza con su primera asignación. Solo cuenta la evidencia registrada antes de cada corte; una calificación faltante no se cuenta como cero.</p>
  <section className={`card ${styles.card}`}><h2>Plan 7/30/90</h2><div className={`gds-phase-grid ${styles.phaseGrid}`}>{CHECKPOINTS.map(c=><div className={`gds-phase ${styles.phase}`} key={c.key}><h3>{c.label}</h3><p>{c.goal}</p></div>)}</div></section>
  <section className={`card ${styles.card}`}><h2>Informe posterior al plan</h2>
   <div className={`gds-kpis ${styles.metrics}`}><div className="card gds-kpi"><p className="gds-kpi-label">Terminaron los 90 días</p><p className="gds-kpi-value">{summary.finished} / {summary.people}</p></div><div className="card gds-kpi"><p className="gds-kpi-label">En curso</p><p className="gds-kpi-value">{summary.inProgress}</p></div></div>
   {summary.finished>0?<><p>Cumplieron el arranque: {pct(summary.rates.start)} · el ritmo: {pct(summary.rates.pace)} · el dominio: {pct(summary.rates.mastery)} · Promedio: {summary.score??'—'}</p>
    {summary.competencies.length>0&&<ul>{summary.competencies.map(c=><li key={c.name}><span translate="no">{c.name}</span>: {c.score} ({c.people} personas)</li>)}</ul>}
    <h3>Recomendaciones</h3><ul>{summary.recommendations.map(r=><li key={r}>{r}</li>)}</ul></>:<p className="muted">El informe posterior aparece cuando al menos una persona completa 90 días desde su primera asignación.</p>}
  </section>
  <section className={`card ${styles.card}`}><h2>Avance por persona</h2>{plans.length?<div className={`vivo-table-scroll ${styles.tableScroll}`} role="region" aria-label="Avance por persona" tabIndex={0}><table><thead><tr><th scope="col">Persona</th><th scope="col">Día</th><th scope="col">Completadas</th><th scope="col">Promedio</th>{CHECKPOINTS.map(c=><th scope="col" key={c.key}>{c.label}</th>)}</tr></thead>
   <tbody>{plans.map(p=><tr key={p.user_id}><th scope="row" translate="no">{p.display_name}</th><td>{p.elapsedDays??'—'}</td><td>{p.completed}/{p.assigned}</td><td>{p.score??'—'}</td>{p.checkpoints.map(c=><td key={c.key}>{checkpointLabel(c.status)}</td>)}</tr>)}</tbody></table></div>:<p className={styles.empty}>Aún no hay planes de evaluación visibles.</p>}</section>
 </main></LocalizedContent>;
}

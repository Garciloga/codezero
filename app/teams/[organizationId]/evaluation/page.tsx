import {notFound} from 'next/navigation';
import Link from 'next/link';
import {evaluationReport} from '../../../../lib/evaluation-server';
import {CHECKPOINTS,checkpointLabel} from '../../../../lib/evaluation-report';
import LocalizedContent from '../../../components/localization/server';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
const pct=(n:number|null)=>n==null?'—':n+' %';
/** Evaluation reports: 7/30/90-day plan per person and the post-plan team report. */
export default async function EvaluationPage({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params,report=await evaluationReport(org);if(!report)notFound();
 const {summary,plans}=report;
 return <LocalizedContent><main className="wrap gds-app">
  <header className="gx-heading gds-app-heading-row"><div><p className="gx-eyebrow" translate="no">{report.organization.name}</p><h1>Informes de evaluación</h1></div><div className="gds-heading-actions"><a className="btn secondary" href={`/api/teams/${org}/evaluation`}>Descargar CSV</a></div></header>
  <p><Link href={`/teams/${org}`}>← Volver a mi compañía</Link></p>
  <p className="muted">El plan de cada persona empieza con su primera asignación. Solo cuenta la evidencia registrada antes de cada corte; una calificación faltante no se cuenta como cero.</p>
  <section className="card"><h2>Plan 7/30/90</h2><div className="gds-phase-grid">{CHECKPOINTS.map(c=><div className="gds-phase" key={c.key}><h3>{c.label}</h3><p>{c.goal}</p></div>)}</div></section>
  <section className="card"><h2>Informe posterior al plan</h2>
   <div className="gds-kpis"><div className="card gds-kpi"><p className="gds-kpi-label">Terminaron los 90 días</p><p className="gds-kpi-value">{summary.finished} / {summary.people}</p></div><div className="card gds-kpi"><p className="gds-kpi-label">En curso</p><p className="gds-kpi-value">{summary.inProgress}</p></div></div>
   {summary.finished>0?<><p>Cumplieron el arranque: {pct(summary.rates.start)} · el ritmo: {pct(summary.rates.pace)} · el dominio: {pct(summary.rates.mastery)} · Promedio: {summary.score??'—'}</p>
    {summary.competencies.length>0&&<ul>{summary.competencies.map(c=><li key={c.name}><span translate="no">{c.name}</span>: {c.score} ({c.people} personas)</li>)}</ul>}
    <h3>Recomendaciones</h3><ul>{summary.recommendations.map(r=><li key={r}>{r}</li>)}</ul></>:<p className="muted">El informe posterior aparece cuando al menos una persona completa 90 días desde su primera asignación.</p>}
  </section>
  <section className="card"><h2>Avance por persona</h2><div className="vivo-table-scroll"><table><thead><tr><th>Persona</th><th>Día</th><th>Completadas</th><th>Promedio</th>{CHECKPOINTS.map(c=><th key={c.key}>{c.label}</th>)}</tr></thead>
   <tbody>{plans.map(p=><tr key={p.user_id}><td translate="no">{p.display_name}</td><td>{p.elapsedDays??'—'}</td><td>{p.completed}/{p.assigned}</td><td>{p.score??'—'}</td>{p.checkpoints.map(c=><td key={c.key}>{checkpointLabel(c.status)}</td>)}</tr>)}</tbody></table></div></section>
 </main></LocalizedContent>;
}

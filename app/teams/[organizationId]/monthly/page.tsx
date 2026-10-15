import './monthly.css';
import {notFound} from 'next/navigation';
import {loadMonthlyReport} from '../../../../lib/monthly-report-server';
import LocalizedContent from '../../../components/localization/server';

export default async function Monthly({params,searchParams}:{
  params:Promise<{organizationId:string}>;
  searchParams:Promise<{month?:string;team?:string}>;
}) {
  const {organizationId:org}=await params, q=await searchParams;
  const month=q.month??new Date().toISOString().slice(0,7);
  let data;
  try { data=await loadMonthlyReport(org,month,q.team??null); } catch { notFound(); }
  if (!data) notFound();
  const {report,d,teams}=data;
  const filters=new URLSearchParams({month,...(q.team?{team:q.team}:{})}).toString();
  return <LocalizedContent><main className="wrap monthly-report">
    <h1>Reporte mensual</h1><p translate="no">{d.organization.name}</p>
    <form method="get" className="monthly-report-filters">
      <label>Mes<input name="month" type="month" required defaultValue={month}/></label>
      <label>Equipo<select name="team" defaultValue={q.team??''}>
        <option value="">Todos los equipos</option>
        {teams.map(t=><option key={t.id} value={t.id} translate="no">{t.name}</option>)}
      </select></label>
      <button className="btn">Ver reporte</button>
    </form>
    <section className="card">
      <p>Personas activas · {report.rows.length}</p>
      <p>Actividades completadas · {report.completed}</p>
      <p>Asignaciones vencidas · {report.overdue}</p>
      <p>Objetivos cumplidos · {report.goalsMet}</p>
      <p>Objetivos vencidos · {report.goalsOverdue}</p>
      <p>Práctica revisada; no desempeño laboral real. El alcance corresponde a los miembros visibles actualmente.</p>
      <p id="monthly-method">Solo se comparan personas con evidencia revisada suficiente en ambos cortes. La falta de datos no representa falta de habilidad.</p>
      <div className="vivo-table-scroll" role="region" aria-labelledby="monthly-table-caption" tabIndex={0}>
        <table aria-describedby="monthly-method">
          <caption id="monthly-table-caption">Competencias con revisión humana</caption>
          <thead><tr><th scope="col">Competencias</th><th scope="col">Nivel actual</th><th scope="col">Cambio mensual</th><th scope="col">Personas con evidencia</th><th scope="col">Personas comparables</th></tr></thead>
          <tbody>{report.competencies.map(c=><tr key={c.key}>
            <th scope="row">{c.name}</th><td>{c.average??'Sin evidencia suficiente'}</td>
            <td>{c.change??'Sin evidencia suficiente'}</td><td>{c.evidencePeople}</td><td>{c.comparedPeople}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>
    <p className="monthly-report-downloads">
      <a className="btn" href={`/api/teams/${org}/monthly?${filters}&format=pdf`}>Descargar reporte PDF</a>
      <a className="btn secondary" href={`/api/teams/${org}/monthly?${filters}&format=csv`}>Descargar reporte CSV</a>
    </p>
  </main></LocalizedContent>;
}

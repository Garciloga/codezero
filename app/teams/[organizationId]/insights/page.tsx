import {buttonClass} from '../../../ui';
import styles from '../team-report.module.css';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {loadMonthlyReport} from '../../../../lib/monthly-report-server';
import {monthlyBounds} from '../../../../lib/monthly-team-report';
import {teamImpactSummary,teamRecommendations} from '../../../../lib/skills-intelligence/recommendations';
import LocalizedContent from '../../../components/localization/server';
import { Button } from "../../../ui";

export const dynamic = 'force-dynamic';
export const metadata = {title:'Acciones de desarrollo del equipo · Garciloga',robots:{index:false,follow:false}};

export default async function TeamInsights({params,searchParams}:{
  params:Promise<{organizationId:string}>;
  searchParams:Promise<{month?:string;team?:string}>;
}) {
  const {organizationId} = await params;
  const q = await searchParams;
  const month = typeof q.month === 'string' ? q.month : new Date().toISOString().slice(0,7);
  try {monthlyBounds(month);} catch {notFound();}
  // Existing loader verifies current organization membership, management role, and RLS.
  let data:Awaited<ReturnType<typeof loadMonthlyReport>>;
  try {data=await loadMonthlyReport(organizationId,month,q.team??null);} catch {notFound();}
  if(!data)notFound();
  const {report,d,teams}=data;
  const impact=teamImpactSummary(report);
  const actions=teamRecommendations(report);
  const filters=new URLSearchParams({month,...(q.team?{team:q.team}:{})}).toString();
  return <LocalizedContent><main className={`wrap gx-page ${styles.page}`}>
    <header className={styles.header}>
      <div className="gx-heading"><p className="gx-eyebrow">Inteligencia de habilidades · Solo roles autorizados</p><h1>De los indicadores a las acciones</h1></div>
      <p translate="no">{d.organization.name} · {month}</p>
      <p>Estas orientaciones se derivan de evidencias de aprendizaje y asignaciones visibles para tu rol. No son evaluaciones de desempeño, ascensos ni decisiones laborales automáticas.</p>
      <p><Link className={buttonClass({variant:'secondary'})} href={`/teams/${organizationId}/monthly?${filters}`}>Ver reporte de origen</Link></p>
    </header>
    <form method="get" className={styles.filters} aria-label="Filtrar acciones del equipo">
      <label>Mes <input name="month" type="month" required defaultValue={month}/></label>
      <label>Equipo <select name="team" defaultValue={q.team??''}>
        <option value="">Todos los equipos visibles</option>
        {teams.map(t=><option key={t.id} value={t.id} translate="no">{t.name}</option>)}
      </select></label>
      <Button type="submit">Actualizar análisis</Button>
    </form>
    <section className={styles.section} aria-labelledby="impacto-equipo">
      <h2 id="impacto-equipo">Indicadores con procedencia</h2>
      <div className={styles.metrics}>
        {[
          ['Personas en alcance',impact.peopleInScope],
          ['Actividades revisadas',impact.reviewedActivities],
          ['Asignaciones vencidas',impact.overdueAssignments],
          ['Objetivos vencidos',impact.goalsOverdue],
          ['Competencias sustentadas',impact.supportedCompetencies]
        ].map(([label,value])=><article className={styles.metric} key={String(label)}>
          <p>{label}</p><strong>{value}</strong>
        </article>)}
      </div>
    </section>
    <section className={styles.section} aria-labelledby="acciones-equipo">
      <h2 id="acciones-equipo">Acciones sugeridas para el siguiente ciclo</h2>
      <div className={styles.recommendations}>{actions.map(action=><article className={styles.recommendation} key={action.id}>
        <p className="pill">{action.priority==='attention'?'Revisar con prioridad':'Sugerencia contextual'}</p>
        <h3>{action.title}</h3><p>{action.reason}</p>
        <p><strong>Propuesta:</strong> {action.suggestedAction}</p><p className="muted">{action.evidence}</p>
        <Link className={buttonClass({variant:'secondary'})} href={
          action.kind==='practice'? `/teams/${organizationId}/assign`
           :action.kind==='follow_up'? `/teams/${organizationId}/plans`
           :`/teams/${organizationId}/monthly?${filters}`
        }>{action.kind==='practice'?'Preparar una asignación'
          :action.kind==='follow_up'?'Revisar planes de formación'
          :'Examinar evidencias del reporte'}</Link>
      </article>)}</div>
      <p className="muted">No se muestran respuestas privadas ni árboles individuales. Validar con personas cualquier interpretación; un promedio no demuestra causalidad ni retorno económico.</p>
    </section>
    <nav className={styles.section} aria-label="Siguientes herramientas"><h2>Continuar trabajando</h2>
      <div className={styles.actions}>
        <Link className={buttonClass({variant:'secondary'})} href={`/teams/${organizationId}/monthly?${filters}`}>Reporte mensual</Link>
        <Link className={buttonClass({variant:'secondary'})} href={`/teams/${organizationId}`}>Mi equipo</Link>
        <a className={buttonClass({variant:'secondary'})} href={`/api/teams/${organizationId}/monthly?${filters}&format=pdf`}>Descargar PDF autorizado</a>
      </div>
    </nav>
  </main></LocalizedContent>;
}

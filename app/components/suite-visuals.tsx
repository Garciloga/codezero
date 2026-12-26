import LocalizedContent from './localization/server';
import './suite-visuals.css';

/** Illustrative product visuals. All figures are fictitious and labelled as such. */
const team = [['Customer Support', 82], ['Onboarding', 64], ['Account Management', 71], ['Tech Support', 58]] as const;
const skills = [['Diagnóstico', 4], ['Comunicación', 3], ['Priorización', 3], ['Negociación', 2], ['Liderazgo', 2]] as const;
const trend = [38, 44, 47, 55, 61, 66, 72];
const timeline = [['Mes 1', 'Diagnóstico y programa por puesto'], ['Mes 2', 'Casos en Prisma y primeras evidencias'], ['Mes 3', 'Certificado y plan de 90 días'], ['Mes 6', 'Mentoría y promoción a Team Lead']] as const;

export function SuiteDashboardVisual() {
  return <LocalizedContent><figure className="suite-visual card" id="dashboards" aria-labelledby="suite-dash-title">
    <span className="pill">Dashboard de equipo · Datos ilustrativos</span>
    <h3 id="suite-dash-title">Avance por equipo</h3>
    <ul className="suite-bars">{team.map(([name, value]) => <li key={name}><span>{name}</span><span className="suite-bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-label={name}><i style={{width: value + '%'}}/></span><b>{value + '%'}</b></li>)}</ul>
    <figcaption className="muted">Los indicadores de aprendizaje no equivalen por sí solos a desempeño laboral.</figcaption>
  </figure></LocalizedContent>;
}

export function SuiteDecisionTreeVisual() {
  return <LocalizedContent><figure className="suite-visual card" aria-labelledby="suite-tree-title">
    <span className="pill">Árbol de decisiones · Datos ilustrativos</span>
    <h3 id="suite-tree-title">Un cliente reporta un retraso</h3>
    <ol className="suite-tree">
      <li className="is-chosen"><strong>Confirmar alcance con el cliente</strong><ol><li className="is-good">Detectas la causa real · confianza ↑</li><li>Ajustas la prioridad del ticket</li></ol></li>
      <li><strong>Escalar de inmediato</strong><ol><li className="is-risk">El equipo técnico recibe datos incompletos · tiempo ↑</li></ol></li>
    </ol>
    <figcaption className="muted">Consecuencias simuladas para practicar el criterio.</figcaption>
  </figure></LocalizedContent>;
}

export function SuiteSkillsVisual() {
  return <LocalizedContent><figure className="suite-visual card" id="habilidades" aria-labelledby="suite-skills-title">
    <span className="pill">Habilidades · Datos ilustrativos</span>
    <h3 id="suite-skills-title">Competencias con evidencia</h3>
    <ul className="suite-skills">{skills.map(([name, level]) => <li key={name}><span>{name}</span><span className="suite-dots" role="img" aria-label={name + ': ' + level + '/4'}>{[1, 2, 3, 4].map(n => <i key={n} data-on={n <= level ? 'true' : undefined}/>)}</span></li>)}</ul>
    <figcaption className="muted">Cada nivel se respalda con evidencias revisadas.</figcaption>
  </figure></LocalizedContent>;
}

export function SuiteAnalyticsVisual() {
  const max = 80, w = 280, h = 90;
  const points = trend.map((v, i) => `${(i * w) / (trend.length - 1)},${h - (v / max) * h}`).join(' ');
  return <LocalizedContent><figure className="suite-visual card" aria-labelledby="suite-analytics-title">
    <span className="pill">Analítica · Datos ilustrativos</span>
    <h3 id="suite-analytics-title">Dominio de competencias del área</h3>
    <svg viewBox={`0 0 ${w} ${h}`} className="suite-spark" role="img" aria-label="Tendencia ascendente de 38% a 72% en siete semanas"><polyline points={points} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/></svg>
    <p className="suite-kpis"><span><b>72%</b> dominio</span><span><b>+34</b> puntos</span><span><b>7</b> semanas</span></p>
  </figure></LocalizedContent>;
}

export function SuiteEvolutionVisual() {
  return <LocalizedContent><figure className="suite-visual card" aria-labelledby="suite-evo-title">
    <span className="pill">Evolución profesional · Ejemplo ficticio</span>
    <h3 id="suite-evo-title">De Customer Support a Team Lead</h3>
    <ol className="suite-timeline">{timeline.map(([when, what]) => <li key={when}><b>{when}</b><span>{what}</span></li>)}</ol>
  </figure></LocalizedContent>;
}

export default function SuiteVisuals() {
  return <LocalizedContent><section className="public-section" aria-labelledby="suite-visuals-title">
    <span className="pill">Ejemplos visuales</span>
    <h2 id="suite-visuals-title">Así se ve Garciloga por dentro</h2>
    <p className="muted">Representaciones con datos ficticios de dashboards, decisiones, habilidades, analíticas y evolución profesional.</p>
    <div className="suite-visual-grid"><SuiteDashboardVisual/><SuiteDecisionTreeVisual/><SuiteSkillsVisual/><SuiteAnalyticsVisual/><SuiteEvolutionVisual/></div>
  </section></LocalizedContent>;
}

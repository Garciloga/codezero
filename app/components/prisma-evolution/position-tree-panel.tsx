import type {PositionTreeView} from '../../../lib/prisma-evolution/position-view';
import styles from './position-tree-panel.module.css';

const STATUS_LABEL = {completed: 'Completada', current: 'En curso', locked: 'Bloqueada'} as const;
const INDICATOR_LABEL: Record<string, string> = {quality: 'Calidad', capacity: 'Capacidad', risk: 'Riesgo', trust: 'Confianza', evidence: 'Evidencia'};

/** Presentational, server-rendered. Receives the owner's own projection; locked stages carry no content. */
export default function PositionTreePanel({view}: {view: PositionTreeView}) {
  const shadow = view.longShadow;
  return (
    <section className={styles.panel} aria-labelledby="position-tree-title">
      <header className={styles.header}>
        <p className={styles.kicker}>Simulación profesional · {view.company}</p>
        <h2 id="position-tree-title" className={styles.title}>Tu recorrido del puesto</h2>
        <div className={styles.progress} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={view.progress.completionPercent}
          aria-label={`Avance del recorrido: ${view.progress.completionPercent}%`}>
          <span style={{width: `${view.progress.completionPercent}%`}} />
        </div>
        <p className={styles.meta}>{view.progress.stagesFinished} de {view.totalStages} etapas · Niveles vividos: {view.progress.levelsExperienced.join(', ') || 'ninguno todavía'}</p>
      </header>

      <ol className={styles.tree} aria-label="Etapas del árbol del puesto">
        {view.stages.map(stage => (
          <li key={stage.order} className={styles.stage} data-status={stage.status}>
            <div className={styles.stageHead}>
              <span className={styles.badge}>Nivel {stage.order} · {stage.level}</span>
              <span className={styles.status}>{STATUS_LABEL[stage.status]}</span>
            </div>
            {'title' in stage ? (
              <>
                <h3 className={styles.stageTitle}>{stage.title}</h3>
                {(stage.decisions ?? []).length > 0 && (
                  <ul className={styles.decisions} aria-label="Decisiones observadas">
                    {(stage.decisions ?? []).map(d => <li key={d.sequence}>{d.label} <span className={styles.muted}>· confianza {d.confidence}%{d.assistance === 'guided' ? ' · con guía' : ''}</span></li>)}
                  </ul>
                )}
              </>
            ) : <p className={styles.muted}>Se desbloquea al completar la etapa anterior.</p>}
          </li>
        ))}
      </ol>

      <div className={styles.grid}>
        <article className={styles.card} aria-labelledby="consequences-title">
          <h3 id="consequences-title">Consecuencias</h3>
          <dl className={styles.stats}>
            <div><dt>Inmediatas</dt><dd>{view.consequences.totals.immediate}</dd></div>
            <div><dt>Pendientes visibles</dt><dd>{view.consequences.pendingVisible.length}</dd></div>
            <div><dt>Recuperadas</dt><dd>{view.consequences.totals.recovered}</dd></div>
            <div><dt>Conexiones históricas</dt><dd>{view.historicalLinks}</dd></div>
          </dl>
          {shadow.planted && <p className={styles.note}>Una decisión de {shadow.origin.chapter.replace(/^position-.+-s/, 'la etapa ')} sigue teniendo efectos en {shadow.echoes.length} mes(es) alcanzado(s).</p>}
        </article>
        <article className={styles.card} aria-labelledby="indicators-title">
          <h3 id="indicators-title">Indicadores simulados</h3>
          <dl className={styles.stats}>
            {Object.entries(view.simulatedIndicators).map(([k, v]) => <div key={k}><dt>{INDICATOR_LABEL[k] ?? (k === view.roleIndicator.key ? view.roleIndicator.label.charAt(0).toUpperCase() + view.roleIndicator.label.slice(1) : 'Indicador del puesto')}</dt><dd>{v}</dd></div>)}
          </dl>
        </article>
        <article className={styles.card} aria-labelledby="practice-title">
          <h3 id="practice-title">Áreas por practicar</h3>
          {view.practiceAreas.length ? <ul className={styles.list}>{view.practiceAreas.map(a => <li key={a}>{a}</li>)}</ul>
            : <p className={styles.muted}>Sin áreas sugeridas en las etapas completadas.</p>}
        </article>
      </div>
      <p className={styles.disclaimer}>Resultados de una simulación ficticia. No son una evaluación de desempeño laboral ni una evidencia de competencia.</p>
    </section>
  );
}

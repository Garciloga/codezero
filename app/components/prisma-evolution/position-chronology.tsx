'use client';

/**
 * Personal retrospective panel. Receives only an owner-authorised projection.
 * Not mounted in production until API, permissions and QA gates are complete.
 */
import LocalizedClient from '../localization/client';
import {useState} from 'react';
import type {PositionChronology} from '../../../lib/prisma-evolution/position-content/chronology.ts';
import styles from './position-chronology.module.css';

export default function PositionChronologyPanel({history}: {history: PositionChronology}) {
  const latest = history.months.filter(m => m.chaptersCompleted > 0).at(-1)?.month ?? 1;
  const [month, setMonth] = useState(latest);
  const selected = history.months.find(m => m.month === month) ?? history.months[0];
  const linked = history.historicalConnections.filter(e =>
    Math.ceil(e.fromChapter / 3) === month || Math.ceil(e.toChapter / 3) === month);
  const recoveries = history.months.reduce((sum, m) => sum + m.recovered, 0);
  return (
    <LocalizedClient><section className={styles.panel} aria-labelledby="position-chronology-heading">
      <div className={styles.heading}>
        <div>
          <p className={styles.kicker}>Prisma Evolution 2.0 · Mi recorrido</p>
          <h2 id="position-chronology-heading">Tu evolución profesional simulada</h2>
          <p className={styles.muted}>Explora los meses completados y observa cómo tus decisiones anteriores influyeron en otras.</p>
        </div>
        <div className={styles.progress} aria-label={'Recorrido completado al ' + history.completionPercent + ' por ciento'}>
          <strong>{history.completionPercent}%</strong>
          <span>{history.chaptersCompleted} de {history.chaptersTotal} capítulos</span>
        </div>
      </div>

      <div className={styles.timeline} role="group" aria-label="Explorar meses pasados">
        {history.months.map(m => (
          <button key={m.month} type="button"
            className={[styles.month, m.month === selected.month ? styles.active : '', m.monthCompleted ? styles.done : ''].join(' ')}
            onClick={() => setMonth(m.month)}
            disabled={m.chaptersCompleted === 0}
            aria-pressed={m.month === selected.month}
            aria-label={'Mes ' + m.month + ' · ' + (m.chaptersCompleted === 0 ? 'sin comenzar' : m.chaptersCompleted + ' de 3 capítulos completados')}>
            <span>Mes {m.month}</span><strong>{m.chaptersCompleted === 0 ? '—' : m.monthCompleted ? '✓' : m.chaptersCompleted + '/3'}</strong>
          </button>
        ))}
      </div>

      <div className={styles.summary}>
        <div><span>Decisiones exploradas</span><strong>{history.decisions}</strong></div>
        <div><span>Conexiones históricas</span><strong>{history.historicalConnections.length}</strong></div>
        <div><span>Rutas de recuperación</span><strong>{recoveries}</strong></div>
      </div>

      <div className={styles.detail}>
        <div>
          <h3>Mes {selected.month} · Historia de decisiones</h3>
          <p className={styles.muted}>{selected.chaptersCompleted} de 3 capítulos completados · {selected.decisions} decisiones observadas</p>
          {selected.chapters.length ? (
            <ol className={styles.chapterList}>
              {selected.chapters.map(chapter => (
                <li key={chapter.key}>
                  <h4>Capítulo {chapter.order} · {chapter.title}</h4>
                  <ul>{chapter.decisions.map((decision, index) => (
                    <li key={chapter.key + '-' + index}>
                      <span>{decision.title}</span>
                      <strong>{decision.choice}</strong>
                    </li>
                  ))}</ul>
                </li>
              ))}
            </ol>
          ) : <p className={styles.muted}>Todavía no has completado capítulos de este mes.</p>}
        </div>
        <aside className={styles.effects} aria-label="Consecuencias y conexiones">
          <h3>Conexiones con otros meses</h3>
          {linked.length ? (
            <ul>{linked.map((edge, index) => (
              <li key={edge.from + '-' + edge.to + '-' + index}>
                <span>Capítulo {edge.fromChapter}</span>
                <span className={styles.arrow} aria-hidden="true">→</span>
                <strong>Capítulo {edge.toChapter}</strong>
              </li>
            ))}</ul>
          ) : <p className={styles.muted}>No hay conexiones causales observadas en este mes.</p>}
          {selected.pendingConsequenceCount !== null && <p className={styles.pending}>Consecuencias pendientes al cerrar este período: {selected.pendingConsequenceCount}</p>}
        </aside>
      </div>
      <p className={styles.notice}>Los resultados describen únicamente decisiones dentro de una simulación. No son evaluaciones de desempeño ni certificaciones profesionales.</p>
    </section></LocalizedClient>
  );
}

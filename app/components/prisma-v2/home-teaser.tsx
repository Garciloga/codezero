'use client';
import LocalizedClient from "../localization/client";
import {useMemo, useState} from 'react';
import Link from 'next/link';
import {
  INDICATOR_LABELS, choose, decisionMap, effectiveDelta, nodeBody, nodeOf, scenarioById, startGame, text,
  type IndicatorKey, type Locale,
} from '../../../lib/prisma-engine-v2/index.ts';
import styles from './home-teaser.module.css';
import { Button } from "../../ui";

const COPY = {
  es: {pill: 'Prisma · simulador de trabajo', title: 'Una decisión hoy. Sus consecuencias, después.',
    intro: 'Primera decisión de un caso de Customer Success. Elige y mira qué cambia ahora y qué queda pendiente.',
    now: 'Lo que cambia ahora', later: 'Esta decisión tiene una consecuencia que llegará más adelante en la simulación.',
    noLater: 'Sin consecuencias diferidas visibles… por ahora.', cta: 'Continuar la simulación completa', retry: 'Probar otra opción',
    map: 'Así se ve el mapa: la ruta tomada, las alternativas y los efectos diferidos.', note: 'Caso ficticio. No mide a personas ni empresas reales.'},
  en: {pill: 'Prisma · work simulator', title: 'One decision today. Its consequences, later.',
    intro: 'The first decision of a Customer Success case. Choose and see what changes now and what is still pending.',
    now: 'What changes now', later: 'This decision has a consequence that will arrive later in the simulation.',
    noLater: 'No visible delayed consequences… for now.', cta: 'Continue the full simulation', retry: 'Try another option',
    map: 'This is the map: the path taken, the alternatives and the delayed effects.', note: 'Fictional case. It does not measure real people or companies.'},
} as const;

const SCENARIO = 'cs-renovacion-en-riesgo';
const CONFIG = {seed: 11, archetype: 'analitico', industry: 'saas', difficulty: 'junior'} as const;

export default function PrismaHomeTeaser({locale}: {locale: Locale}) {
  const c = COPY[locale];
  const s = scenarioById(SCENARIO)!;
  const initial = useMemo(() => startGame(s, CONFIG), [s]);
  const [picked, setPicked] = useState<string | null>(null);
  const node = nodeOf(s, initial.node);
  const options = node.options.filter(o => !o.inaction);
  const option = options.find(o => o.id === picked) ?? null;
  const after = useMemo(() => (picked ? choose(s, initial, picked, {events: false}) : initial), [s, initial, picked]);
  const map = useMemo(() => decisionMap(s, after), [s, after]);
  const cols = map.width, rows = map.height, W = 34, H = 22;
  const pos = (id: string) => { const n = map.nodes.find(x => x.id === id)!; return {x: n.x * W + 12, y: n.y * H + 34}; };

  return <LocalizedClient><section className={`gds-block public-section ${styles.teaser}`} aria-labelledby="prisma-teaser-title">
    <span className="pill">{c.pill}</span>
    <h2 id="prisma-teaser-title">{c.title}</h2>
    <p className={styles.intro}>{c.intro}</p>
    <div className={styles.grid}>
      <article className={styles.case}>
        <p className={styles.situation}><strong>{text(node.title, locale)}.</strong> {nodeBody(node, initial, locale)}</p>
        <div className={styles.options} role="group" aria-label={text(node.title, locale)}>
          {options.map(o => <button key={o.id} type="button" className={styles.option} aria-pressed={picked === o.id}
            disabled={!!picked && picked !== o.id} onClick={() => setPicked(o.id)}>{text(o.label, locale)}</button>)}
        </div>
        {option && <div className={styles.result} aria-live="polite">
          <h3>{c.now}</h3>
          <ul>{(Object.entries(effectiveDelta(initial, option)) as [IndicatorKey, number][]).map(([k, v]) =>
            <li key={k} data-good={(k === 'riesgo' ? -v : v) > 0}>{INDICATOR_LABELS[k][locale]} {v > 0 ? '+' : ''}{v}</li>)}</ul>
          <p className={option.deferred?.length ? styles.later : styles.muted}>{option.deferred?.length ? c.later : c.noLater}</p>
          <div className={styles.actions}>
            <Link prefetch={false} className="btn" href="/simulador-prisma">{c.cta} →</Link>
            <Button variant="secondary" onClick={() => setPicked(null)}>{c.retry}</Button>
          </div>
        </div>}
      </article>
      <figure className={styles.map}>
        <svg viewBox={`0 0 ${cols * W + 12} ${rows * H + 44}`} role="img" aria-label={c.map}>
          {map.edges.map((e, i) => { const a = pos(e.from), b = pos(e.to); return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} data-status={e.status}/>; })}
          {s.nodes.flatMap(n => n.options.flatMap(o => (o.deferred ?? []).filter(d => d.atNode).map(d => ({from: n.id, to: d.atNode!})))).map((d, i) => {
            const a = pos(d.from), b = pos(d.to);
            return <path key={`d${i}`} d={`M${a.x},${a.y} C${a.x},${a.y - 26} ${b.x},${b.y - 26} ${b.x},${b.y}`} className={styles.deferred}/>; })}
          {map.nodes.map(n => { const p = pos(n.id); return <circle key={n.id} cx={p.x} cy={p.y} r={n.status === 'current' ? 7 : 5} data-status={n.status} data-kind={n.kind}/>; })}
        </svg>
        <figcaption>{c.map} {c.note}</figcaption>
      </figure>
    </div>
  </section></LocalizedClient>;
}

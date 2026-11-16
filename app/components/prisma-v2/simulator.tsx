'use client';
import {useEffect, useMemo, useRef, useState} from 'react';
import Link from 'next/link';
import {
  ARCHETYPES, DIFFICULTIES, INDICATORS, INDICATOR_LABELS, INDUSTRIES, SCENARIOS_V2, WORLD_VARS,
  availableOptions, choose, debrief, decisionMap, effectiveDelta, exportCarry, investigate, nodeBody, nodeOf, scenarioById,
  startGame, text, timeLimitFor, timeout,
  type ArchetypeKey, type Carry, type DifficultyKey, type GameState, type IndicatorKey, type Locale, type Scenario, type WorldVar,
} from '../../../lib/prisma-engine-v2/index.ts';
import styles from './simulator.module.css';

const COPY = {
  es: {eyebrow: 'PRISMA · SIMULADOR DE DECISIONES', title: 'Decide bajo presión. Mira lo que provoca después.',
    intro: 'Casos ficticios de Customer Success con variables ocultas, efectos diferidos y dilemas sin opción buena. No guarda progreso ni otorga certificados.',
    scenario: 'Escenario', client: 'Tipo de cliente', industry: 'Industria', difficulty: 'Dificultad', seed: 'Semilla', newSeed: 'Otra semilla',
    noTimer: 'Desactivar temporizadores (accesibilidad)', chain: 'Continuar con el estado final del escenario anterior', start: 'Empezar',
    hidden: 'Oculto en esta dificultad', investigate: 'Investigar', investigateCost: 'cuesta tiempo', unknown: 'Sin investigar',
    world: 'Lo que sabes del cliente', seconds: 's', timer: 'Tiempo para decidir', dilemma: 'Dilema: ninguna opción sale gratis',
    log: 'Lo que ha pasado', event: 'Imprevisto', timeoutLog: 'Se acabó el tiempo: no decidiste', deferred: 'Consecuencia diferida',
    defused: 'Una consecuencia pendiente se desactivó', map: 'Mapa de decisiones', mapHint: 'Ruta tomada en verde; rutas no tomadas atenuadas; líneas punteadas: efectos diferidos desde la decisión que los causó.',
    close: 'Cierre', in3m: 'A 3 meses', in1y: 'A 1 año', noReturn: 'Punto de no retorno', noReturnStart: 'Desde el inicio, este cierre ya era el único posible con este cliente.',
    noReturnText: (n: string, o: string) => `A partir de «${n}», al elegir «${o}», el cierre quedó definido.`, noReturnNone: 'El cierre se definió en la última decisión.',
    evolution: 'Evolución de los indicadores', competencies: 'Competencias del puesto que practicaste', skills: 'Ver competencias en Skills Intelligence',
    simulation: 'Resultado de práctica: no es evidencia de competencia ni se guarda.', again: 'Jugar otra vez', next: 'Siguiente escenario encadenado', setup: 'Cambiar configuración',
    locked: 'Requiere condiciones que aún no cumples'},
  en: {eyebrow: 'PRISMA · DECISION SIMULATOR', title: 'Decide under pressure. See what it causes later.',
    intro: 'Fictional Customer Success cases with hidden variables, delayed effects and dilemmas with no good option. No progress is saved and no certificates are issued.',
    scenario: 'Scenario', client: 'Client type', industry: 'Industry', difficulty: 'Difficulty', seed: 'Seed', newSeed: 'Another seed',
    noTimer: 'Turn off timers (accessibility)', chain: 'Continue from the previous scenario\'s final state', start: 'Start',
    hidden: 'Hidden at this difficulty', investigate: 'Investigate', investigateCost: 'costs time', unknown: 'Not investigated',
    world: 'What you know about the client', seconds: 's', timer: 'Time to decide', dilemma: 'Dilemma: no option comes free',
    log: 'What has happened', event: 'Unexpected event', timeoutLog: 'Time ran out: you did not decide', deferred: 'Delayed consequence',
    defused: 'A pending consequence was defused', map: 'Decision map', mapHint: 'Path taken in green; paths not taken faded; dotted lines: delayed effects from the decision that caused them.',
    close: 'Outcome', in3m: 'In 3 months', in1y: 'In 1 year', noReturn: 'Point of no return', noReturnStart: 'From the start, this was the only reachable outcome with this client.',
    noReturnText: (n: string, o: string) => `From "${n}", when you chose "${o}", the outcome was set.`, noReturnNone: 'The outcome was set by the last decision.',
    evolution: 'How the indicators moved', competencies: 'Role competencies you practiced', skills: 'See competencies in Skills Intelligence',
    simulation: 'Practice result: not competency evidence and not saved.', again: 'Play again', next: 'Next chained scenario', setup: 'Change setup',
    locked: 'Requires conditions you do not meet yet'},
} as const;

const NODE_W = 150, NODE_H = 54, GAP_X = 70, GAP_Y = 26;
const randomSeed = () => Math.floor(Math.random() * 1_000_000);

type Setup = {scenario: string; archetype: ArchetypeKey; industry: string; difficulty: DifficultyKey; seed: number; timers: boolean; chain: boolean};

export default function PrismaSimulator({locale}: {locale: Locale}) {
  const c = COPY[locale];
  const L = (t: Parameters<typeof text>[0]) => text(t, locale);
  const scenarios = SCENARIOS_V2.filter(s => s.id.startsWith('cs-'));
  const [setup, setSetup] = useState<Setup>({scenario: scenarios[0].id, archetype: 'analitico', industry: 'saas', difficulty: 'senior', seed: 1, timers: true, chain: false});
  const [carry, setCarry] = useState<Carry | null>(null);
  const [game, setGame] = useState<{s: Scenario; st: GameState; carry?: Carry} | null>(null);
  useEffect(() => { setSetup(x => ({...x, seed: randomSeed()})); }, []);

  const chainable = !!carry && !!scenarioById(carry.from)?.chainsTo?.includes(setup.scenario);
  const begin = (over: Partial<Setup> = {}) => {
    const cfg = {...setup, ...over}; setSetup(cfg);
    const s = scenarioById(cfg.scenario)!;
    const useCarry = cfg.chain && carry && scenarioById(carry.from)?.chainsTo?.includes(s.id) ? carry : undefined;
    setGame({s, carry: useCarry, st: startGame(s, {seed: cfg.seed, archetype: cfg.archetype, industry: cfg.industry, difficulty: cfg.difficulty}, useCarry)});
  };

  if (!game) return <section className={styles.shell} aria-labelledby="prisma-sim-title">
    <header className={styles.hero}>
      <p className="gx-eyebrow">{c.eyebrow}</p>
      <h1 id="prisma-sim-title">{c.title}</h1>
      <p>{c.intro}</p>
    </header>
    <div className={styles.setup}>
      <fieldset className={styles.field}><legend>{c.scenario}</legend>
        <div className={styles.cards}>{scenarios.map(s => <label key={s.id} className={styles.card} data-active={setup.scenario === s.id}>
          <input type="radio" name="scenario" checked={setup.scenario === s.id} onChange={() => setSetup({...setup, scenario: s.id})}/>
          <strong>{L(s.title)}</strong><span>{L(s.brief).replaceAll('{cliente}', locale === 'en' ? 'the client' : 'el cliente')}</span>
        </label>)}</div>
      </fieldset>
      <fieldset className={styles.field}><legend>{c.client}</legend>
        <div className={styles.chips}>{Object.values(ARCHETYPES).map(a => <button type="button" key={a.key} className={styles.chip} aria-pressed={setup.archetype === a.key}
          title={L(a.description)} onClick={() => setSetup({...setup, archetype: a.key})}>{L(a.label)}</button>)}</div>
        <p className={styles.help}>{L(ARCHETYPES[setup.archetype].description)}</p>
      </fieldset>
      <div className={styles.row}>
        <label className={styles.field}><span>{c.industry}</span>
          <select value={setup.industry} onChange={e => setSetup({...setup, industry: e.target.value})}>
            {INDUSTRIES.map(i => <option key={i.key} value={i.key}>{L(i.label)}</option>)}
          </select></label>
        <fieldset className={styles.field}><legend>{c.difficulty}</legend>
          <div className={styles.chips}>{Object.values(DIFFICULTIES).map(d => <button type="button" key={d.key} className={styles.chip} aria-pressed={setup.difficulty === d.key}
            onClick={() => setSetup({...setup, difficulty: d.key})}>{L(d.label)}</button>)}</div></fieldset>
        <label className={styles.field}><span>{c.seed}</span>
          <span className={styles.inline}><input type="number" inputMode="numeric" value={setup.seed} onChange={e => setSetup({...setup, seed: Number(e.target.value) || 0})}/>
            <button type="button" className={styles.chip} onClick={() => setSetup({...setup, seed: randomSeed()})}>{c.newSeed}</button></span></label>
      </div>
      <label className={styles.check}><input type="checkbox" checked={!setup.timers} onChange={e => setSetup({...setup, timers: !e.target.checked})}/>{c.noTimer}</label>
      {chainable && <label className={styles.check}><input type="checkbox" checked={setup.chain} onChange={e => setSetup({...setup, chain: e.target.checked})}/>{c.chain}</label>}
      <button type="button" className={styles.primary} onClick={() => begin()}>{c.start}</button>
    </div>
  </section>;

  return <Play key={`${game.s.id}-${game.st.config.seed}`} c={c} L={L} locale={locale} game={game} timers={setup.timers}
    onState={st => setGame({...game, st})}
    onFinish={st => setCarry(exportCarry(game.s, st))}
    onAgain={() => begin({seed: randomSeed(), chain: false})}
    onSetup={() => setGame(null)}
    onNext={id => begin({scenario: id, seed: randomSeed(), chain: true})}/>;
}

type Copy = typeof COPY[Locale];
function Play({c, L, locale, game, timers, onState, onFinish, onAgain, onSetup, onNext}: {
  c: Copy; L: (t: Parameters<typeof text>[0]) => string; locale: Locale; game: {s: Scenario; st: GameState; carry?: Carry}; timers: boolean;
  onState: (st: GameState) => void; onFinish: (st: GameState) => void; onAgain: () => void; onSetup: () => void; onNext: (id: string) => void;
}) {
  const {s, st} = game;
  const node = nodeOf(s, st.node);
  const visible = new Set<IndicatorKey>(DIFFICULTIES[st.config.difficulty].visible);
  const limit = timers && !st.finished ? timeLimitFor(s, st) : null;
  const [left, setLeft] = useState<number | null>(limit);
  const stRef = useRef(st); stRef.current = st;
  const decisionKey = `${st.node}-${st.decisions}`;
  useEffect(() => { setLeft(limit); }, [decisionKey, limit]);
  useEffect(() => {
    if (left === null) return;
    if (left <= 0) { apply(timeout(s, stRef.current)); return; }
    const id = setTimeout(() => setLeft(v => (v === null ? v : v - 1)), 1000);
    return () => clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);
  const apply = (next: GameState) => { onState(next); if (next.finished) onFinish(next); };
  const map = useMemo(() => decisionMap(s, st), [s, st]);
  const report = useMemo(() => (st.finished ? debrief(s, st, game.carry) : null), [s, st, game.carry]);
  const options = availableOptions(s, st);
  const locked = node.options.filter(o => !options.includes(o));
  const close = st.close ? s.closes.find(x => x.id === st.close)! : null;
  const optLabel = (nodeId: string, id: string) => L(nodeOf(s, nodeId).options.find(o => o.id === id)!.label);
  const ev = (id: string) => s.events?.find(e => e.id === id);

  return <section className={styles.shell}>
    <header className={styles.playHead}>
      <div><p className="gx-eyebrow">{L(s.title)} · {L(ARCHETYPES[st.config.archetype].label)} · {L(DIFFICULTIES[st.config.difficulty].label)}</p>
        <h1>{st.finished && close ? L(close.title) : L(node.title)}</h1></div>
      <button type="button" className={styles.chip} onClick={onSetup}>{c.setup}</button>
    </header>

    <ul className={styles.meters} aria-label={locale === 'en' ? 'Indicators' : 'Indicadores'}>
      {INDICATORS.map(k => <li key={k} data-hidden={!visible.has(k)} data-risk={k === 'riesgo'}>
        <span>{INDICATOR_LABELS[k][locale]}</span>
        {visible.has(k) ? <><strong>{st.indicators[k]}</strong><i style={{width: `${st.indicators[k]}%`}}/></> : <em title={c.hidden}>?</em>}
      </li>)}
    </ul>

    <div className={styles.layout}>
      <div className={styles.main}>
        {!st.finished && <article className={styles.node} data-kind={node.kind}>
          {node.kind === 'dilemma' && <p className={styles.badge}>{c.dilemma}</p>}
          <p className={styles.body}>{nodeBody(node, st, locale)}</p>
          {left !== null && limit && <div className={styles.timer} role="timer" aria-label={c.timer}>
            <span style={{width: `${(left / limit) * 100}%`}}/><b>{left}{c.seconds}</b></div>}
          <div className={styles.options}>{options.map(o => {
            const d = effectiveDelta(st, o);
            return <button type="button" key={o.id} className={styles.option} data-inaction={!!o.inaction} onClick={() => apply(choose(s, st, o.id))}>
              <span>{L(o.label)}</span>
              {st.config.difficulty === 'junior' && <small>{(Object.entries(d) as [IndicatorKey, number][]).map(([k, v]) => `${INDICATOR_LABELS[k][locale]} ${v > 0 ? '+' : ''}${v}`).join(' · ')}</small>}
            </button>;
          })}
          {locked.map(o => <button type="button" key={o.id} className={styles.option} disabled title={c.locked}><span>{L(o.label)}</span><small>{c.locked}</small></button>)}</div>
        </article>}

        {st.finished && close && report && <article className={styles.debrief}>
          <p className={styles.badge}>{c.close}</p>
          <p className={styles.body}>{L(close.summary)}</p>
          <div className={styles.epilogues}><div><h3>{c.in3m}</h3><p>{L(close.epilogue3m)}</p></div><div><h3>{c.in1y}</h3><p>{L(close.epilogue1y)}</p></div></div>
          <h3>{c.noReturn}</h3>
          <p>{!report.noReturn ? c.noReturnNone : report.noReturn.option ? c.noReturnText(L(nodeOf(s, report.noReturn.node).title), optLabel(report.noReturn.node, report.noReturn.option)) : c.noReturnStart}</p>
          <h3>{c.evolution}</h3>
          <ul className={styles.sparks}>{INDICATORS.map(k => <li key={k}><span>{INDICATOR_LABELS[k][locale]}</span><Spark values={report.series[k]} risk={k === 'riesgo'}/>
            <b>{report.series[k][0]} → {report.series[k].at(-1)}</b></li>)}</ul>
          <h3>{c.competencies}</h3>
          <ul className={styles.tags}>{report.competencies.map(x => <li key={x.key}>{x.label} ×{x.count}</li>)}</ul>
          <p className={styles.help}>{c.simulation} <Link prefetch={false} href="/competencies">{c.skills}</Link></p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={onAgain}>{c.again}</button>
            {s.chainsTo?.map(id => <button type="button" key={id} className={styles.chip} onClick={() => onNext(id)}>{c.next}: {L(scenarioById(id)!.title)}</button>)}
          </div>
        </article>}

        {!st.finished && <section className={styles.world} aria-label={c.world}>
          <h2>{c.world}</h2>
          <ul>{WORLD_VARS.map((v: WorldVar) => <li key={v}>
            {st.revealed.includes(v) ? <span>{L(s.world[v].find(x => x.id === st.world[v])!.label)}</span>
              : <button type="button" className={styles.chip} onClick={() => apply(investigate(s, st, v))}>{c.investigate}: {varName(v, locale)} <small>({c.investigateCost})</small></button>}
          </li>)}</ul>
        </section>}
      </div>

      <aside className={styles.log} aria-label={c.log}>
        <h2>{c.log}</h2>
        <ol>{[...st.history].reverse().map(h => <li key={h.seq} data-kind={h.kind}>
          {h.kind === 'event' && <><b>{c.event}: {L(ev(h.event!)!.title)}</b><p>{L(ev(h.event!)!.body)}</p></>}
          {h.kind === 'investigate' && <p>{c.investigate}: {varName(h.reveal!, locale)}</p>}
          {(h.kind === 'choice' || h.kind === 'timeout') && <p>{h.kind === 'timeout' && <b>{c.timeoutLog}. </b>}{optLabel(h.node, h.option!)}</p>}
          {h.triggered.map((t, i) => <p key={i} className={styles.deferred}>{t.defused ? c.defused : `${c.deferred}: ${L(t.text)}`}</p>)}
        </li>)}</ol>
      </aside>
    </div>

    <section className={styles.mapWrap} aria-label={c.map}>
      <h2>{c.map}</h2><p className={styles.help}>{c.mapHint}</p>
      <div className={styles.mapScroll}>
        <svg width={map.width * (NODE_W + GAP_X) + 16} height={map.height * (NODE_H + GAP_Y) + NODE_H} role="img" aria-label={c.map}>
          {map.edges.map((e, i) => { const a = center(map, e.from), b = center(map, e.to);
            return <line key={i} x1={a.x + NODE_W / 2} y1={a.y} x2={b.x - NODE_W / 2} y2={b.y} className={styles[`edge_${e.status}`]}/>; })}
          {map.deferred.map((d, i) => { const a = center(map, d.from), b = center(map, d.to);
            return <path key={`d${i}`} d={`M${a.x},${a.y - NODE_H / 2} C${a.x},${a.y - NODE_H * 1.6} ${b.x},${b.y - NODE_H * 1.6} ${b.x},${b.y - NODE_H / 2}`} className={styles.deferredLine} data-fired={d.fired} data-defused={d.defused}/>; })}
          {map.nodes.map(n => { const p = center(map, n.id);
            return <g key={n.id} className={`${styles.mapNode} ${styles[`node_${n.status}`]}`} data-kind={n.kind}>
              <rect x={p.x - NODE_W / 2} y={p.y - NODE_H / 2} width={NODE_W} height={NODE_H} rx={NODE_H / 2}/>
              <text x={p.x} y={p.y + 4} textAnchor="middle">{clip(L(nodeOf(s, n.id).title), 22)}</text>
            </g>; })}
        </svg>
      </div>
    </section>
  </section>;
}

function center(map: ReturnType<typeof decisionMap>, id: string) {
  const n = map.nodes.find(x => x.id === id)!;
  return {x: n.x * (NODE_W + GAP_X) + NODE_W / 2 + 8, y: n.y * (NODE_H + GAP_Y) + NODE_H / 2 + NODE_H};
}
const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
function varName(v: WorldVar, locale: Locale) {
  const N = {humorCliente: ['humor del cliente', 'client mood'], presupuesto: ['presupuesto', 'budget'], competidor: ['competencia', 'competition'], interlocutor: ['interlocutor', 'counterpart']} as const;
  return N[v][locale === 'en' ? 1 : 0];
}
function Spark({values, risk}: {values: number[]; risk: boolean}) {
  const w = 96, h = 28, step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / 100) * h).toFixed(1)}`).join(' ');
  return <svg width={w} height={h} aria-hidden="true" className={styles.spark} data-risk={risk}><polyline points={pts}/></svg>;
}

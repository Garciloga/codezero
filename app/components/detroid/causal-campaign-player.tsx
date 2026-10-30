'use client';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import styles from './causal-campaign-player.module.css';

type Campaign = {id: string; version: number; chapters: {id: string; title: string; month: number}[]};
type View = {id: string; revision: number; chapter: string; month: number; node: string; title: string; context: string[];
  dilemma: {tradeoffs: string[]} | null; finished: boolean; metrics: Record<string, number>; commitments: string[]; decisions: number;
  events: string[]; choices: {id: string; label: string; difficulty: number}[]};
type Board = {ownerId: string; displayName: string; own: boolean; runId: string | null; campaignId: string; chapter: string; month: number; decisions: number; finished: boolean}[];
type Inspection = View & {ownerId: string; history: Entry[]};
type Entry = {index: number; status: string; irreversible: boolean; explanation: string};
const LABELS: Record<string, string> = {'resources.cash': 'Caja', 'resources.capacity': 'Capacidad', 'risks.supply': 'Riesgo de suministro', 'relationships.supplier': 'Relación con proveedor', 'relationships.team': 'Relación con equipo'};
const EVENTS: Record<string, string> = {supplier_ultimatum: 'El proveedor exclusivo impone un ultimátum de precio y volumen.'};
const ERRORS: Record<string, string> = {FORBIDDEN: 'Solo líderes del equipo y administradores pueden abrir campañas de otras personas.', STALE_DECISION: 'La campaña avanzó en otra pestaña. Recargamos el estado.', CHOICE_UNAVAILABLE: 'Esa opción ya no está disponible.', RATE_LIMITED: 'Demasiadas solicitudes; espera un momento.', NOT_FOUND: 'No encontramos esta campaña en la organización elegida.'};
const newId = () => 'r' + crypto.randomUUID().replaceAll('-', '').slice(0, 24);

export default function CausalCampaignPlayer({organizations, campaigns}: {organizations: {id: string; name: string; leader?: boolean}[]; campaigns: Campaign[]}) {
  const [org, setOrg] = useState(organizations[0]?.id ?? ''), [campaign] = useState(campaigns[0]);
  const [runId, setRunId] = useState(''), [view, setView] = useState<View | null>(null), [history, setHistory] = useState<Entry[] | null>(null);
  const [choice, setChoice] = useState(''), [reason, setReason] = useState(''), [confidence, setConfidence] = useState(60);
  const [board, setBoard] = useState<Board | null>(null), [inspection, setInspection] = useState<Inspection | null>(null);
  const [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const request = useRef<string | null>(null), abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => { setView(null); setHistory(null); setBoard(null); setInspection(null); }, [org]);
  const leader = organizations.find(o => o.id === org)?.leader === true;

  async function call(method: 'GET' | 'POST', query: Record<string, string>, body?: unknown) {
    abort.current?.abort(); const c = new AbortController(); abort.current = c;
    const res = await fetch('/api/detroid/causal?' + new URLSearchParams({org, ...query}), {method, cache: 'no-store', credentials: 'same-origin', signal: c.signal,
      ...(body ? {headers: {'content-type': 'application/json'}, body: JSON.stringify(body)} : {})});
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Error(ERRORS[data?.error] ?? 'No pudimos completar la acción. Intenta de nuevo.');
    return data;
  }
  async function run(fn: () => Promise<void>) { if (busy) return; setBusy(true); setMessage(''); try { await fn(); } catch (e) { if (!(e instanceof DOMException)) setMessage((e as Error).message); } finally { setBusy(false); } }
  const refresh = (id: string) => run(async () => { setView(await call('GET', {id})); setHistory(null); });
  const start = () => run(async () => {
    const id = newId(); await call('POST', {}, {action: 'start', id, campaignId: campaign.id, campaignVersion: campaign.version});
    setRunId(id); setView(await call('GET', {id}));
  });
  const decide = (e: FormEvent) => { e.preventDefault(); if (!view || !choice) return; run(async () => {
    request.current ??= newId(); // reused on retry so a double submit stays idempotent
    try {
      const next = await call('POST', {}, {action: 'decide', id: view.id, command: {requestId: request.current, node: view.node, choice, reason, confidence, assistance: 'independent'}});
      setView(next); setChoice(''); setReason(''); request.current = null; setHistory(null);
    } catch (err) { if ((err as Error).message === ERRORS.STALE_DECISION) { request.current = null; setView(await call('GET', {id: view.id})); } throw err; }
  }); };
  const loadBoard = () => run(async () => { setBoard(await call('GET', {view: 'board'})); });
  const inspect = (ownerId: string, id: string) => run(async () => { setInspection(await call('GET', {view: 'inspect', owner: ownerId, id})); });
  const loadHistory = () => view && run(async () => { setHistory((await call('GET', {id: view.id, view: 'history'})).entries); });

  if (!organizations.length) return <section className={styles.root}><p className={styles.card}>Necesitas pertenecer a una organización activa para jugar campañas causales.</p></section>;
  return <section className={styles.root} aria-busy={busy}>
    <header className={styles.card}>
      <h1>Campaña causal Prisma</h1>
      <p>Tus decisiones se conservan entre capítulos y pueden tener consecuencias meses después. No hay una única respuesta correcta.</p>
      <div className={styles.row}>
        <label>Organización<select value={org} onChange={e => setOrg(e.target.value)} disabled={busy}>{organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
        <label>Reanudar campaña<input type="text" value={runId} onChange={e => setRunId(e.target.value)} placeholder="Identificador" maxLength={100}/></label>
        <button type="button" className="secondary" onClick={() => runId && refresh(runId)} disabled={busy || !/^[a-zA-Z0-9_-]{1,100}$/.test(runId)}>Abrir</button>
        <button type="button" onClick={start} disabled={busy || !org}>Nueva campaña</button>
      </div>
    </header>
    {message && <p role="alert" className={styles.card}>{message}</p>}
    <section className={styles.card} aria-labelledby="board-title">
      <div className={styles.row}><h2 id="board-title">Progreso del equipo</h2><button type="button" className="secondary" onClick={loadBoard} disabled={busy || !org}>Actualizar progreso</button></div>
      <p>Ves tu progreso y el de tus compañeros. Las decisiones y el contenido de cada campaña son privados{leader ? '; como líder o administrador puedes revisar en modo lectura las campañas de tu equipo' : ''}.</p>
      {board && (board.length ? <table><thead><tr><th scope="col">Persona</th><th scope="col">Capítulo</th><th scope="col">Mes</th><th scope="col">Decisiones</th><th scope="col">Estado</th>{leader && <th scope="col"><span className="sr-only">Revisar</span></th>}</tr></thead>
        <tbody>{board.map((b, i) => <tr key={b.ownerId + i}><td>{b.displayName}{b.own && ' (tú)'}</td><td>{campaign.chapters.find(c => c.id === b.chapter)?.title ?? b.chapter}</td><td>{b.month}</td><td>{b.decisions}</td><td>{b.finished ? 'Terminada' : 'En curso'}</td>
          {leader && <td>{!b.own && b.runId && <button type="button" className="secondary" onClick={() => inspect(b.ownerId, b.runId!)} disabled={busy}>Revisar</button>}</td>}</tr>)}</tbody></table>
        : <p>Aún no hay campañas en esta organización.</p>)}
    </section>
    {inspection && <section className={styles.card} aria-label="Revisión en modo lectura">
      <div className={styles.row}><h2>Revisión (solo lectura)</h2><button type="button" className="secondary" onClick={() => setInspection(null)}>Cerrar</button></div>
      <p>{campaign.chapters.find(c => c.id === inspection.chapter)?.title} · mes {inspection.month} · {inspection.decisions} decisiones</p>
      <dl className={styles.metrics}>{Object.entries(inspection.metrics).map(([k, v]) => <div key={k}><dt>{LABELS[k] ?? k}</dt><dd>{v}</dd></div>)}</dl>
      <ol className={styles.history}>{inspection.history.map(h => <li key={h.index}>{h.explanation}{h.irreversible && ' · irreversible'}</li>)}</ol>
    </section>}
    {view && <>
      <ol className={styles.timeline} aria-label="Capítulos">{campaign.chapters.map(c => <li key={c.id} aria-current={c.id === view.chapter ? 'step' : undefined}>{c.title} · mes {c.month}</li>)}</ol>
      <article className={styles.card}>
        <h2>{view.title}</h2>
        {view.events.map(e => <p key={e} className={styles.event}><strong>Evento:</strong> {EVENTS[e] ?? e}</p>)}
        {view.context.map(t => <p key={t}>{t}</p>)}
        {view.dilemma && <><h3>Tensiones del dilema</h3><ul>{view.dilemma.tradeoffs.map(t => <li key={t}>{t}</li>)}</ul></>}
        <dl className={styles.metrics}>{Object.entries(view.metrics).map(([k, v]) => <div key={k}><dt>{LABELS[k] ?? k}</dt><dd>{v}</dd></div>)}</dl>
        {view.commitments.length > 0 && <p>Compromisos vigentes: {view.commitments.join(', ')}</p>}
      </article>
      {!view.finished ? <form className={styles.card} onSubmit={decide}>
        <fieldset className={styles.choices} disabled={busy}><legend>Opciones disponibles</legend>
          {view.choices.map(c => <label key={c.id} className={styles.choice}><input type="radio" name="choice" value={c.id} checked={choice === c.id} onChange={() => setChoice(c.id)}/><span>{c.label}{c.difficulty > 0 && <> · dificultad {c.difficulty}</>}</span></label>)}
        </fieldset>
        <label>Justifica tu decisión<textarea value={reason} onChange={e => setReason(e.target.value)} minLength={10} maxLength={4000} required/></label>
        <label>Confianza: {confidence}%<input type="range" min={0} max={100} value={confidence} onChange={e => setConfidence(Number(e.target.value))}/></label>
        <button type="submit" disabled={busy || !choice || reason.trim().length < 10}>Decidir</button>
      </form> : <p className={styles.card}>Campaña cerrada tras {view.decisions} decisiones.</p>}
      <section className={styles.card}>
        <div className={styles.row}><h2>Historial causal</h2><button type="button" className="secondary" onClick={loadHistory} disabled={busy}>Ver qué causó cada consecuencia</button></div>
        {history && <ol className={styles.history}>{history.map(h => <li key={h.index}>{h.explanation}{h.irreversible && ' · irreversible'}</li>)}</ol>}
      </section>
      <p>Identificador para reanudar: <code>{view.id}</code></p>
    </>}
  </section>;
}

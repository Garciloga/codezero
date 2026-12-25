import LocalizedServer from "../localization/server";
import type {ReactNode} from 'react';
import {STATE_LABELS, type EvidenceState} from '../../../lib/detroid/prisma-analytics';
import s from './prisma-analytics.module.css';

export const STATES: EvidenceState[] = ['validated', 'observed', 'pending_review', 'no_evidence'];
const COLORS: Record<EvidenceState, string> = {validated: 'var(--pa-validated)', observed: 'var(--pa-observed)', pending_review: 'var(--pa-pending)', no_evidence: 'var(--pa-none)'};
const fmt = (v: number | null | undefined, unit = '') => v === null || v === undefined ? '—' : `${v}${unit}`;

export function Root({children}: {children: ReactNode}) { return <LocalizedServer><div className={s.root}>{children}</div></LocalizedServer>; }
export function Panel({title, note, children, id}: {title: string; note?: string; children: ReactNode; id?: string}) {
  return <LocalizedServer><section className={s.panel} aria-labelledby={id}><h2 id={id}>{title}</h2>{note && <p>{note}</p>}{children}</section></LocalizedServer>;
}
export function Cards({items}: {items: {label: string; value: number | string | null; note?: string}[]}) {
  return <LocalizedServer><div className={s.cards}>{items.map(i => <article key={i.label} className={s.card}><span>{i.label}</span><strong>{i.value ?? '—'}</strong>{i.note && <small>{i.note}</small>}</article>)}</div></LocalizedServer>;
}
export function Badge({state}: {state: EvidenceState}) { return <LocalizedServer><span className={`${s.badge} ${s[state]}`}>{STATE_LABELS[state]}</span></LocalizedServer>; }
export function Legend() { return <LocalizedServer><ul className={s.legend} aria-label="Estados de evidencia">{STATES.map(st => <li key={st}><Badge state={st}/></li>)}</ul></LocalizedServer>; }
export function Notice({children}: {children: ReactNode}) { return <LocalizedServer><p className={s.notice} role="note">{children}</p></LocalizedServer>; }
export function Two({children}: {children: ReactNode}) { return <LocalizedServer><div className={s.two}>{children}</div></LocalizedServer>; }
export function List({children}: {children: ReactNode}) { return <LocalizedServer><ul className={s.list}>{children}</ul></LocalizedServer>; }
export function Delta({v, unit = ''}: {v: number | null}  & {unit?: string}) {
  if (v === null) return <LocalizedServer><span>—</span></LocalizedServer>;
  return <LocalizedServer><span className={`${s.delta} ${v > 0 ? s.up : v < 0 ? s.down : ''}`}>{v > 0 ? '▲ +' : v < 0 ? '▼ ' : '= '}{v}{unit}</span></LocalizedServer>;
}

/** Multi-series line chart. Same data in an accessible table; null = suppressed/unknown, never zero. */
export function TrendChart({title, labels, series, max, unit}: {title: string; labels: string[]; series: {name: string; values: (number | null)[]}[]; max: number; unit: string}) {
  const W = 640, H = 220, L = 36, R = 12, T = 12, B = 30, w = W - L - R, h = H - T - B;
  const x = (i: number) => L + (labels.length < 2 ? w / 2 : i * w / (labels.length - 1));
  const y = (v: number) => T + h - Math.min(1, v / (max || 1)) * h;
  const path = (vals: (number | null)[]) => vals.reduce((d, v, i) => v === null ? d : d + `${d && vals[i - 1] !== null && vals[i - 1] !== undefined ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`, '');
  const palette = ['var(--pa-validated)', 'var(--pa-observed)', 'var(--pa-pending)', 'currentColor'];
  const any = series.some(se => se.values.some(v => v !== null));
  return <LocalizedServer><figure style={{margin: 0}}>
    {any ? <svg className={s.chart} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} (${unit}). Datos en la tabla.`}>
      {[0, .25, .5, .75, 1].map(f => <g key={f}><line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} stroke="currentColor" opacity=".12"/><text x={2} y={y(max * f) + 4} fontSize="10" fill="currentColor">{Number.isInteger(max * f) ? max * f : (max * f).toFixed(1)}</text></g>)}
      {series.map((se, k) => <g key={se.name}><path d={path(se.values)} fill="none" stroke={palette[k % palette.length]} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
        {se.values.map((v, i) => v === null ? null : <circle key={i} cx={x(i)} cy={y(v)} r="4" fill={palette[k % palette.length]}><title>{`${se.name} · ${labels[i]}: ${v} ${unit}`}</title></circle>)}</g>)}
      {labels.map((l, i) => <text key={l} x={x(i)} y={H - 8} fontSize="10" textAnchor="middle" fill="currentColor">{l}</text>)}
    </svg> : <Notice>Sin datos suficientes o suprimidos por privacidad para dibujar esta serie.</Notice>}
    {series.length > 1 && <figcaption><ul className={s.legend}>{series.map((se, k) => <li key={se.name} style={{color: palette[k % palette.length]}} className={s.badge}>{se.name}</li>)}</ul></figcaption>}
    <details><summary>Ver datos de la gráfica</summary><div className={s.scroll}><table className={s.data}><caption>{title} · {unit}</caption>
      <thead><tr><th scope="col">Serie</th>{labels.map(l => <th scope="col" key={l}>{l}</th>)}</tr></thead>
      <tbody>{series.map(se => <tr key={se.name}><th scope="row">{se.name}</th>{se.values.map((v, i) => <td key={i}>{fmt(v)}</td>)}</tr>)}</tbody></table></div></details>
  </figure></LocalizedServer>;
}

type HeatRow = {key: string; name: string; teamworkCritical?: boolean; states: Record<EvidenceState, {value: number | null; suppressed: boolean; percent: number | null}>};
/** Competency × evidence-state heatmap. Text values in every cell; color is never the only signal. */
export function StateHeatmap({rows, caption}: {rows: HeatRow[]; caption: string}) {
  return <LocalizedServer><div className={s.scroll} role="region" aria-label={caption} tabIndex={0}><table className={s.heat}><caption>{caption}</caption>
    <thead><tr><th scope="col">Competencia</th>{STATES.map(st => <th scope="col" key={st}>{STATE_LABELS[st]}</th>)}</tr></thead>
    <tbody>{rows.map(r => <tr key={r.key}><th scope="row">{r.name}{r.teamworkCritical && <span className={s.critical} title="Crítica para el trabajo conjunto">● conjunto</span>}</th>
      {STATES.map(st => { const c = r.states[st];
        return <td key={st} className={c.suppressed ? s.sup : undefined} style={{['--v' as string]: c.percent ?? 0, ['--cell' as string]: COLORS[st]}}
          title={c.suppressed ? 'Suprimido: grupo pequeño' : `${c.value} personas`}>{c.suppressed ? '·' : c.percent === null ? '—' : `${c.percent}%`}</td>; })}</tr>)}</tbody></table></div></LocalizedServer>;
}
/** Units × competencies heatmap of validated coverage %. */
export function CoverageHeatmap({units, columns, caption}: {units: {id: string; name: string; values: (number | null)[]; suppressed: boolean}[]; columns: {key: string; name: string}[]; caption: string}) {
  return <LocalizedServer><div className={s.scroll} role="region" aria-label={caption} tabIndex={0}><table className={s.heat}><caption>{caption}</caption>
    <thead><tr><th scope="col">Unidad</th>{columns.map(c => <th scope="col" key={c.key}>{c.name}</th>)}</tr></thead>
    <tbody>{units.map(u => <tr key={u.id}><th translate="no" scope="row">{u.name}</th>{u.suppressed ? <td className={s.sup} colSpan={columns.length}>Grupo pequeño: suprimido para proteger la identidad</td>
      : u.values.map((v, i) => <td key={i} style={{['--v' as string]: v ?? 0}} className={v === null ? s.sup : undefined}>{v === null ? '·' : `${v}%`}</td>)}</tr>)}</tbody></table></div></LocalizedServer>;
}
export function Bars({items, unit = '%', max = 100}: {items: {label: string; value: number | null; note?: string}[]; unit?: string; max?: number}) {
  return <LocalizedServer><div className={s.bars}>{items.map(i => <div key={i.label} className={s.bar}><span>{i.label}</span>
    <div className={s.track} role="img" aria-label={`${i.label}: ${fmt(i.value, unit)}`}><div className={s.fill} style={{width: `${i.value === null ? 0 : Math.min(100, i.value / max * 100)}%`}}/></div>
    <strong>{fmt(i.value, unit)}</strong></div>)}</div></LocalizedServer>;
}
export const styles = s;

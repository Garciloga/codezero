import LocalizedContent from '../components/localization/server';
import {radarAxis, radarPoints} from '../../lib/home-dashboard';

type Axis = {name: string; value: number; target: number | null};

/** Radar from real competency levels (0–4). The dashed line is the level expected for the position. */
export default function Radar({axes, label}: {axes: Axis[]; label: string}) {
  const n = axes.length;
  if (n < 3) return null;
  const cx = 160, cy = 160, r = 112;
  const ring = (f: number) => radarPoints(axes.map(() => f), r, cx, cy);
  const hasTarget = axes.every(a => a.target !== null);
  const description = `${label}. ` + axes.map(a => `${a.name}: nivel ${a.value} de 4${a.target !== null ? `, esperado ${a.target}` : ''}`).join('; ');
  return (
    <LocalizedContent><svg className="inicio-radar" viewBox="-110 -10 540 340" role="img" aria-label={description}>
      {[1, 0.75, 0.5, 0.25].map(f => (
        <polygon key={f} points={ring(f)} fill={f === 1 ? 'color-mix(in srgb,currentColor 4%,transparent)' : 'none'} stroke="color-mix(in srgb,currentColor 16%,transparent)" strokeWidth="1"/>
      ))}
      {axes.map((_, i) => {
        const end = radarAxis(i, n, r, cx, cy);
        return <line key={i} x1={cx} y1={cy} x2={end.x} y2={end.y} stroke="color-mix(in srgb,currentColor 14%,transparent)" strokeWidth="1"/>;
      })}
      {hasTarget && (
        <polygon points={radarPoints(axes.map(a => (a.target ?? 0) / 4), r, cx, cy)} fill="none" stroke="var(--i-bad)" strokeWidth="2.5" strokeDasharray="6 5" strokeLinejoin="round"/>
      )}
      <polygon points={radarPoints(axes.map(a => a.value / 4), r, cx, cy)} fill="color-mix(in srgb,var(--i-good) 20%,transparent)" stroke="var(--i-good)" strokeWidth="2.5" strokeLinejoin="round"/>
      {axes.map((a, i) => {
        const p = radarAxis(i, n, r + 16, cx, cy);
        return <text key={a.name} x={p.x} y={p.y + 4} textAnchor={p.anchor}>{a.name}</text>;
      })}
    </svg></LocalizedContent>
  );
}

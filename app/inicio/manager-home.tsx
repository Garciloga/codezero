import Link from 'next/link';
import DashboardPurpose from '../components/dashboard-purpose';
import LocalizedContent from '../components/localization/server';
import EnterpriseHomePersonalizer from '../components/enterprise-home-personalizer';
import {
  PERSON_STATUS_LABELS, assignedProgressSummary, competencyHeatmap, oneOnOneScript, personStatus, sortByAttention, statusCounts,
} from '../../lib/home-dashboard';

export type TeamPerson = {
  user_id: string;
  display_name: string;
  job_title: string | null;
  percent: number | null;
  total: number;
  completed: number;
  pending: number;
  overdue?: number;
  alert: string | null;
  strongest: string | null;
  weakest: string | null;
  competencies: {name: string; score: number | null}[];
};

export type ManagerHomeData = {
  name: string;
  greeting: string;
  organizationName: string;
  base: string;
  people: TeamPerson[];
  selected: string | null;
};

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase() || 'GA';
}

export default function ManagerHome({data,evidence,management,unavailable=false,translate=(s:string)=>s}: {data: ManagerHomeData;evidence?:React.ReactNode;management?:React.ReactNode;unavailable?:boolean;translate?:(s:string)=>string}) {
  if(unavailable)return <LocalizedContent><section className="inicio-hero"><h1>Mi equipo</h1><p>No pudimos cargar todas las métricas del equipo.</p></section>{evidence}</LocalizedContent>;
  const people = sortByAttention(data.people);
  const counts = statusCounts(people);
  const progress = assignedProgressSummary(people);
  const average = progress.average;
  const pending = people.reduce((n, p) => n + p.pending, 0);
  const alerts = people.filter(p => p.alert || ['risk', 'unknown'].includes(personStatus(p)));
  const heat = competencyHeatmap(people);
  const focus = people.find(p => p.user_id === data.selected) ?? people[0] ?? null;
  const script = focus ? oneOnOneScript({...focus,strongest:focus.strongest?translate(focus.strongest):null,weakest:focus.weakest?translate(focus.weakest):null}) : null;
  const attention = counts.risk + counts.warn + counts.unknown;
  const cols = `minmax(110px,150px) repeat(${Math.max(heat.names.length, 1)},minmax(0,1fr))`;

  return (
    <LocalizedContent>
      <EnterpriseHomePersonalizer view="manager" organizationId={data.base}>
      <section className="inicio-hero" aria-label="Resumen del equipo">
        <div className="inicio-hero-main">
          <div style={{display: 'flex', flexDirection: 'column', gap: 10}}>
            <p className="inicio-eyebrow"><span translate="no">{data.organizationName}</span> · {people.length} {people.length === 1 ? 'persona' : 'personas'}</p>
            <h1>{data.greeting}, <span translate="no">{data.name}</span>. {people.length === 0 ? 'Todavía no hay personas en tu equipo.' : attention === 0 ? (counts.none === people.length ? 'Aún no hay formación asignada al equipo.' : 'No hay alertas registradas por ahora.') : attention === 1 ? '1 persona necesita tu atención.' : `${attention} personas necesitan tu atención.`}</h1>
          </div>
          <div className="inicio-chips">
            <Link prefetch={false} className="inicio-btn" href={data.base + '/assign'}>Asignar aprendizaje</Link>
            <Link prefetch={false} className="inicio-btn ghost" href={data.base + '/monthly'}>Reporte mensual</Link>
          </div>
        </div>
        <div className="inicio-kpis">
          <div className="inicio-kpi"><span className="inicio-kpi-label">Avance promedio</span><span className="inicio-kpi-value">{average === null ? '—' : `${average}%`}</span><span className="inicio-kpi-note">{progress.measured} de {progress.assigned} con datos</span></div>
          <div className="inicio-kpi"><span className="inicio-kpi-label">En riesgo</span><span className="inicio-kpi-value" style={{color: 'var(--i-coral)'}}>{counts.risk}</span><span className="inicio-kpi-note">{counts.warn} más en atención · {counts.unknown} sin avance disponible</span></div>
          <div className="inicio-kpi"><span className="inicio-kpi-label">Actividades pendientes</span><span className="inicio-kpi-value">{pending}</span><span className="inicio-kpi-note">de todo el equipo</span></div>
          <div className="inicio-kpi"><span className="inicio-kpi-label">En ritmo</span><span className="inicio-kpi-value">{counts.ok}</span><span className="inicio-kpi-note">{counts.none} sin asignaciones</span></div>
        </div>
      </section>

      <DashboardPurpose audience="manager"/>
      {management}
      {evidence}
      <section className="inicio-card" aria-labelledby="semaforo-title">
        <div className="inicio-card-head">
          <h2 id="semaforo-title">Semáforo del equipo</h2>
          <div className="inicio-chips">
            <span className="inicio-pill ok">{counts.ok} en ritmo</span>
            <span className="inicio-pill warn">{counts.warn} atención</span>
            <span className="inicio-pill risk">{counts.risk} en riesgo</span>
            <span className="inicio-pill unknown">{counts.unknown} sin avance disponible</span>
          </div>
        </div>
        {people.length ? (
          <div className="inicio-table" role="region" aria-label="Tabla de personas y avance, desplazable horizontalmente" tabIndex={0}>
            <table>
              <thead><tr><th scope="col">Persona</th><th scope="col">Puesto</th><th scope="col">Avance</th><th scope="col">Estado</th><th scope="col">Pendiente</th><th scope="col"><span className="sr-only">Acciones</span></th></tr></thead>
              <tbody>
                {people.map(p => {
                  const status = personStatus(p);
                  return (
                    <tr key={p.user_id}>
                      <td><div style={{display: 'flex', alignItems: 'center', gap: 12}}><span className="inicio-avatar" aria-hidden="true">{initials(p.display_name)}</span><span style={{fontWeight: 700}} translate="no">{p.display_name}</span></div></td>
                      <td className="inicio-muted">{p.job_title ?? '—'}</td>
                      <td style={{minWidth: 180}}>{p.percent === null || !Number.isFinite(p.percent) || p.percent < 0 || p.percent > 100 ? <span className="inicio-muted">{p.total > 0 ? 'Avance no disponible' : 'Sin asignaciones'}</span> : <div style={{display: 'flex', alignItems: 'center', gap: 10}}><div className={`inicio-bar ${status === 'risk' ? 'bad' : ''}`} style={{flex: 1}}><i style={{width: `${p.percent}%`}}/></div><b>{p.percent}%</b></div>}</td>
                      <td><span className={`inicio-pill ${status}`}>{PERSON_STATUS_LABELS[status]}</span></td>
                      <td className="inicio-muted">{p.alert ?? (p.pending ? `${p.pending} ${p.pending === 1 ? 'actividad' : 'actividades'}` : '—')}</td>
                      <td style={{textAlign: 'right', whiteSpace: 'nowrap'}}>
                        <Link prefetch={false} href={`?vista=manager&persona=${encodeURIComponent(p.user_id)}#guion-1a1`} style={{fontWeight: 700, color: 'var(--i-bad)', textDecoration: 'none', marginRight: 14}}>Guion 1:1</Link>
                        <Link prefetch={false} href={`${data.base}/person/${encodeURIComponent(p.user_id)}`} style={{fontWeight: 700, textDecoration: 'none'}}>Perfil</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="inicio-empty">Aún no hay personas en tu equipo. Invítalas para empezar a ver su avance.</p>}
      </section>

      <div className="inicio-row">
        <section className="inicio-card wide gx-enterprise-heatmap" aria-labelledby="calor-title">
          <h2 id="calor-title">Mapa de calor de brechas</h2>
          <p className="inicio-muted">Nivel validado multiplicado por 25 para mostrarlo de 0 a 100. El color describe el nivel; las brechas se comparan contra el perfil esperado en la matriz anterior.</p>
          {heat.names.length ? (
            <div className="inicio-table" role="region" aria-label="Tabla de competencias desplazable" tabIndex={0}>
              <div className="inicio-heat" role="table" aria-label="Competencias por persona">
                <div className="inicio-heat-row" role="row" style={{gridTemplateColumns: cols}}>
                  <span role="columnheader"><span className="sr-only">Persona</span></span>
                  {heat.names.map(n => <span key={n} role="columnheader" className="inicio-heat-head">{n}</span>)}
                </div>
                {heat.rows.map(r => (
                  <div key={r.user_id} className="inicio-heat-row" role="row" style={{gridTemplateColumns: cols}}>
                    <span role="rowheader" style={{fontWeight: 600, fontSize: 14}} translate="no">{r.display_name}</span>
                    {r.cells.map(c => <span key={c.name} role="cell" aria-label={`${r.display_name}, ${translate(c.name)}: ${c.score === null ? 'sin evaluación' : `${c.score} de 100`}`} className={`inicio-cell ${c.band}`}>{c.score ?? '—'}</span>)}
                  </div>
                ))}
                <div className="inicio-heat-row" role="row" style={{gridTemplateColumns: cols, borderTop: '1px dashed var(--i-line)', paddingTop: 6}}>
                  <span role="rowheader" style={{fontWeight: 700, fontSize: 14}}>Promedio</span>
                  {heat.averages.map(a => <span key={a.name} role="cell" aria-label={`${translate(a.name)}: ${a.average === null ? 'sin evaluación' : `${a.average} de 100`}`} style={{textAlign: 'center', fontWeight: 700, color: a.average !== null && a.average < 50 ? 'var(--i-bad)' : undefined}}>{a.average ?? '—'}</span>)}
                </div>
              </div>
            </div>
          ) : <p className="inicio-empty">El mapa aparece cuando haya actividades calificadas en el equipo.</p>}
        </section>

        <section className="inicio-card alert" aria-labelledby="alertas-title">
          <h2 id="alertas-title">Alertas</h2>
          {alerts.length ? (
            <ul className="inicio-list">
              {alerts.slice(0, 5).map(p => (
                <li key={p.user_id}>
                  <div className="inicio-stack"><span style={{fontWeight: 700}} translate="no">{p.display_name}</span><small style={{color: 'inherit'}}>{p.alert ?? (p.percent === null || !Number.isFinite(p.percent) ? 'Avance no disponible' : `Avance de ${p.percent}%`)}</small></div>
                  <Link prefetch={false} className="inicio-btn" style={{minHeight: 40, padding: '0 14px', fontSize: 14}} href={data.base + '/assign'}>Asignar refuerzo</Link>
                </li>
              ))}
            </ul>
          ) : <p>Sin alertas por ahora.</p>}
        </section>
      </div>

      <section id="guion-1a1" className="inicio-row gx-enterprise-coaching" aria-label="Guion para tu próximo 1:1" style={{scrollMarginTop: 90}}>
        <div className="inicio-card wide">
          {focus && script ? (
            <>
              <div className="inicio-card-head">
                <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
                  <span className="inicio-avatar" style={{width: 52, height: 52, flexBasis: 52, fontSize: 17}} aria-hidden="true">{initials(focus.display_name)}</span>
                  <div className="inicio-stack">
                    <span className="inicio-next-label">Guion para tu próximo 1:1</span>
                    <h2 translate="no">{focus.display_name}</h2>
                  </div>
                </div>
                <span className="inicio-muted">Generado con su avance y evidencias</span>
              </div>
              <div className="inicio-script">
                <div><h3>1 · Reconoce</h3><p style={{fontWeight: 600}}>{script.recognize}</p></div>
                <div><h3>2 · Temas</h3><ol>{script.topics.map(t => <li key={t} style={{fontWeight: 600}}>{t}</li>)}</ol></div>
                <div><h3>3 · Pregunta sugerida</h3><p style={{fontFamily: 'var(--fuente-titulo,inherit)', fontWeight: 700, fontSize: 18, lineHeight: 1.3}}>{script.question}</p></div>
              </div>
              <div className="inicio-chips">
                <Link prefetch={false} className="inicio-btn" href={data.base + '/messages'}>Enviarle un mensaje</Link>
                <Link prefetch={false} className="inicio-btn ghost" href={`${data.base}/person/${encodeURIComponent(focus.user_id)}`}>Ver su perfil completo</Link>
              </div>
            </>
          ) : <p className="inicio-empty">Cuando tengas personas en tu equipo, aquí verás un guion para cada conversación 1:1.</p>}
        </div>
        {people.length > 1 && (
          <div className="inicio-card board">
            <h2>Elige con quién</h2>
            <p className="inicio-muted">Primero aparecen quienes más necesitan la conversación.</p>
            <nav className="inicio-people-pick" aria-label="Personas para el 1:1">
              {people.slice(0, 12).map(p => (
                <Link prefetch={false} key={p.user_id} aria-current={p.user_id === focus?.user_id ? 'true' : undefined} href={`?vista=manager&persona=${encodeURIComponent(p.user_id)}#guion-1a1`} translate="no">{p.display_name}</Link>
              ))}
            </nav>
          </div>
        )}
      </section>
      </EnterpriseHomePersonalizer>
    </LocalizedContent>
  );
}


import LocalizedServer from "../localization/server";
import Link from 'next/link';
import {STATE_LABELS, type teamAnalytics} from '../../../lib/detroid/prisma-analytics';
import {Badge, Bars, Cards, Delta, Legend, List, Notice, Panel, Root, StateHeatmap, TrendChart, Two, STATES, styles as s} from './blocks';

type Data = ReturnType<typeof teamAnalytics>;
export default function TeamDashboard({data,organizationId,individualMaps=false}: {data: Data;organizationId:string;individualMaps?:boolean}) {
  const months = data.trend.map(t => t.month.slice(2));
  const critical = data.teamworkCritical;
  return <LocalizedServer><Root>
    {!data.aggregatesReleased && <Notice>Tu equipo tiene menos de {data.minimumCell} personas: los agregados se ocultan para proteger la identidad. Puedes ver el estado de cada persona bajo tu responsabilidad.</Notice>}
    <Cards items={[
      {label: 'Personas a tu cargo', value: data.population},
      {label: 'Con alguna competencia validada', value: data.progress.peopleWithVerified},
      {label: 'Con práctica en 30 días', value: data.progress.peopleWithRecentPractice},
      {label: 'Objetivos alcanzados', value: data.progress.goals?.goals ? `${data.progress.goals.met}/${data.progress.goals.goals}` : '—'},
    ]}/>
    <Two>
      <Panel title="Mapa de calor del equipo" note={"% de personas por estado de evidencia. Los grupos pequeños aparecen tramados."}>
        <Legend/><StateHeatmap rows={data.heatmap} caption={"Cobertura del equipo por competencia y estado"}/>
      </Panel>
      <Panel title="Tendencia mensual" note={"% de personas con nivel validado en competencias críticas para el trabajo conjunto."}>
        <TrendChart title="Cobertura validada · competencias críticas" labels={months} max={100} unit="%"
          series={critical.map(c => ({name: c.name, values: data.trend.map(t => t.verifiedCoverage[c.key as keyof typeof t.verifiedCoverage])}))}/>
        {data.periodComparison && <details><summary>Comparación {data.periodComparison.from} → {data.periodComparison.to}</summary>
          <List>{data.periodComparison.deltas.map(d => <li key={d.key}><span>{d.name} <Delta v={d.delta} unit=" pp"/></span></li>)}</List></details>}
      </Panel>
    </Two>
    <Two>
      <Panel title="Crecimiento destacable" note={"Subidas de nivel respaldadas por evidencia. En orden alfabético: no es un ranking."}>
        {data.growth.length ? <List>{data.growth.slice(0, 12).map(g => <li key={`${g.userId}-${g.key}-${g.month}`}><strong><span translate="no">{g.displayName}</span> · {g.name}</strong>
          <small>Nivel {g.from} → {g.to} en {g.month} · {g.evidenceIds.length} evidencia(s)</small></li>)}</List> : <Notice>Sin cambios de nivel con evidencia en el periodo.</Notice>}
      </Panel>
      <Panel title="Oportunidades de acompañamiento" note={"Motivos concretos y revisables. No es una evaluación de desempeño."}>
        {data.coaching.length ? <List>{data.coaching.map(c => <li key={c.userId}><strong translate="no">{c.displayName}</strong>{c.reasons.map(r => <small key={r.code}>{r.detail}</small>)}</li>)}</List> : <Notice>Sin señales de acompañamiento.</Notice>}
      </Panel>
    </Two>
    <Two>
      <Panel title="Propuestas de capacitación" note={"Por competencia, nunca por persona."}>
        {data.trainingProposals.length ? <List>{data.trainingProposals.map(p => <li key={p.key}><strong>{p.name}{p.teamworkCritical ? ' · crítica en equipo' : ''}</strong>
          <small>{p.reason}{p.share !== null ? ` · ${p.share}% bajo lo esperado` : ''}</small>{p.activities.map(a => <small key={a.key}>→ {a.title}</small>)}</li>)}</List> : <Notice>Sin propuestas (o grupo demasiado pequeño).</Notice>}
      </Panel>
      <Panel title="Objetivos del equipo">
        {data.progress.goals ? <Bars items={[{label: 'Alcanzados', value: data.progress.goals.met}, {label: 'En progreso', value: data.progress.goals.inProgress}, {label: 'Sin evidencia', value: data.progress.goals.noEvidence}, {label: 'Vencidos', value: data.progress.goals.overdue}]}
          unit="" max={Math.max(1, data.progress.goals.goals)}/> : <Notice>Datos agregados ocultos por tamaño de grupo.</Notice>}
      </Panel>
    </Two>
    <details className={s.panel}><summary>Personas bajo tu responsabilidad ({data.people.length})</summary>
      <p>Los estados de evidencia son independientes de Prisma. Los recorridos personales solo pueden verse cuando el integrante los comparte expresamente.</p>
      <div className={s.scroll}><table className={s.data}><caption>Estado por persona y competencia</caption>
        <thead><tr><th scope="col">Persona</th><th scope="col">Expediente 360</th>{individualMaps&&<th scope="col">Recorridos Prisma</th>}{data.heatmap.map(h => <th scope="col" key={h.key}>{h.name}</th>)}</tr></thead>
        <tbody>{data.people.map(p => <tr key={p.userId}><th translate="no" scope="row">{p.displayName}</th><td><Link prefetch={false} href={'/analytics/prisma/equipo/integrante?'+new URLSearchParams({empresa:organizationId,integrante:p.userId})}>Ver perfil y mapas de calor</Link></td>{individualMaps&&<td><Link href={'/analytics/prisma/equipo/decisiones?'+new URLSearchParams({empresa:organizationId,integrante:p.userId})}>Ver compartidos</Link></td>}{data.heatmap.map(h => <td key={h.key}><Badge state={p.states[h.key as keyof typeof p.states]}/></td>)}</tr>)}</tbody></table></div>
      <small>{STATES.map(st => STATE_LABELS[st]).join(' · ')}</small>
    </details>
  </Root></LocalizedServer>;
}

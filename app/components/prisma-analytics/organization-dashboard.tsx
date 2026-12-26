import LocalizedServer from "../localization/server";
import {KEYS, type organizationAnalytics} from '../../../lib/detroid/prisma-analytics';
import {COMPETENCIES} from '../../../lib/competency-matrix';
import {Bars, Cards, CoverageHeatmap, Legend, List, Notice, Panel, Root, StateHeatmap, TrendChart, Two, styles as s} from './blocks';

type Data = ReturnType<typeof organizationAnalytics>;
export default function OrganizationDashboard({data, exportHref, cohortForm}: {data: Data; exportHref: string; cohortForm?: React.ReactNode}) {
  const months = data.trend.map(t => t.month.slice(2));
  const columns = KEYS.map(k => ({key: k, name: COMPETENCIES[k]}));
  const released = data.units.filter(u => !u.suppressed);
  return <LocalizedServer><Root>
    {!data.aggregatesReleased && <Notice>La organización tiene menos de {data.minimumCell} personas: los indicadores agregados se ocultan.</Notice>}
    <Cards items={[
      {label: 'Personas', value: data.population},
      {label: 'Participación 30 días', value: data.participation.percent === null ? '—' : `${data.participation.percent}%`},
      {label: 'Objetivos alcanzados', value: data.completion?.goals ? `${data.completion.met}/${data.completion.goals}` : '—', note: 'Planes de desarrollo'},
      {label: 'Unidades con datos', value: `${released.length}/${data.units.length}`, note: 'El resto, grupo pequeño'},
    ]}/>
    <Panel title="Mapa de calor empresarial" note={"% de personas con nivel validado por unidad y competencia."}>
      <CoverageHeatmap caption={"Cobertura validada por unidad"} columns={columns}
        units={data.units.map(u => ({id: u.id, name: u.name, suppressed: u.suppressed, values: u.suppressed ? [] : KEYS.map(k => u.heatmap!.find(r => r.key === k)!.states.validated.percent)}))}/>
    </Panel>
    <Two>
      <Panel title="Tendencia de desarrollo" note={"% de la organización con alguna competencia validada."}>
        <TrendChart title="Personas con competencia validada" labels={months} max={100} unit="%" series={[{name: 'Organización', values: data.trend.map(t => t.peopleWithVerifiedPercent)},
          ...released.slice(0, 3).map(u => ({name: u.name, values: u.trend!.map(t => t.peopleWithVerifiedPercent)}))]}/>
      </Panel>
      <Panel title="Cobertura de competencias verificadas"><Legend/><StateHeatmap rows={data.coverage} caption={"Organización por competencia y estado"}/></Panel>
    </Two>
    <Two>
      <Panel title="Participación y finalización por unidad">
        <Bars items={released.map(u => ({label: u.name, value: u.participation!.percent}))}/>
        <details><summary>Objetivos de desarrollo por unidad</summary><List>{released.map(u => <li key={u.id}><strong translate="no">{u.name}</strong><small>{u.planCompletion!.met}/{u.planCompletion!.goals} alcanzados · {u.planCompletion!.overdue} vencidos</small></li>)}</List></details>
      </Panel>
      <Panel title="Brechas de formación por área" note={"% de personas bajo el nivel esperado por su puesto."}>
        {released.length ? released.map(u => <details key={u.id}><summary translate="no">{u.name}</summary><Bars items={u.gaps!.filter(g => g.share !== 0).map(g => ({label: g.name, value: g.share}))}/></details>) : <Notice>Sin unidades con tamaño suficiente.</Notice>}
      </Panel>
    </Two>
    <Two>
      <Panel title="Prioridades formativas recomendadas" note="Por competencia. Explicables y revisables; no clasifican personas.">
        {data.priorities.length ? <List>{data.priorities.map(p => <li key={p.key}><strong>{p.name}</strong><small>{p.reason}{p.share !== null ? ` · ${p.share}%` : ''}{p.pendingReview ? ` · ${p.pendingReview} pendientes de revisión` : ''}</small></li>)}</List> : <Notice>Sin prioridades detectadas.</Notice>}
      </Panel>
      <Panel title="Indicadores de inversión">
        <List>{data.investment.map(i => <li key={i.key}><strong>{i.label}: {i.value ?? '—'}</strong><small>{i.unit}. {i.guidance}</small></li>)}</List>
      </Panel>
    </Two>
    <Panel title="Comparación de cohortes autorizadas" note={"Solo entre unidades con tamaño suficiente."}>
      {cohortForm}
      {data.cohortComparison?.status === 'released' ? <TrendChart title="Cobertura validada por competencia" labels={data.cohortComparison.rows.map(r => r.name.split(' ')[0])} max={100} unit="%"
        series={[{name: data.cohortComparison.a.name, values: data.cohortComparison.rows.map(r => r.a)}, {name: data.cohortComparison.b.name, values: data.cohortComparison.rows.map(r => r.b)}]}/>
        : data.cohortComparison ? <Notice>Comparación no disponible: alguna unidad es demasiado pequeña.</Notice> : <Notice>Elige dos unidades para compararlas.</Notice>}
    </Panel>
    <Panel title="Reporte mensual" note={"CSV solo con agregados; cada descarga queda auditada."}>
      <a className={s.badge} href={exportHref}>Descargar reporte del mes (CSV)</a>
    </Panel>
    <Notice>Los intentos de Prisma son personales y no se agregan aquí. Estos datos describen aprendizaje con evidencia; no miden desempeño laboral ni sirven para contratar, despedir o promover.</Notice>
  </Root></LocalizedServer>;
}

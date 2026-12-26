import LocalizedServer from "../localization/server";
import type {individualAnalytics} from '../../../lib/detroid/prisma-analytics';
import {Badge, Bars, Cards, Delta, Legend, List, Notice, Panel, Root, TrendChart, Two} from './blocks';

type Data = ReturnType<typeof individualAnalytics>;
const GOAL: Record<string, string> = {met: 'Alcanzado', in_progress: 'En progreso', no_evidence: 'Sin evidencia aún'};

export default function IndividualDashboard({data}: {data: Data}) {
  const months = data.monthly.map(m => m.month.slice(2));
  const prev = data.comparison.previousMonth;
  return <LocalizedServer><Root>
    <Cards items={[
      {label: 'Competencias validadas', value: data.stateCounts.validated, note: 'Revisadas por una persona'},
      {label: 'Avance observado', value: data.stateCounts.observed, note: 'Aún sin validación'},
      {label: 'Pendientes de revisión', value: data.stateCounts.pending_review},
      {label: 'Capítulos completados', value: data.narrative ? `${data.narrative.completed}/${data.narrative.total}` : '—', note: 'Prisma · simulación'},
    ]}/>
    <Two>
      <Panel title="Evolución mensual" note={"Competencias con nivel validado (≥3) al cierre de cada mes."}>
        <TrendChart title="Evolución mensual de competencias" labels={months} max={10} unit="competencias"
          series={[{name: 'Validadas', values: data.monthly.map(m => m.verified)}, {name: 'Con evidencia', values: data.monthly.map(m => m.withEvidence)}]}/>
        {prev && <p>Frente a {prev.from}: validadas <Delta v={prev.verifiedDelta}/> · con evidencia <Delta v={prev.withEvidenceDelta}/>
          {data.comparison.threeMonths && <> · 3 meses: <Delta v={data.comparison.threeMonths.verifiedDelta}/></>}</p>}
      </Panel>
      <Panel title="Mapa de competencias" note={"Cada estado es distinto: no tener evidencia no significa bajo desempeño."}>
        <Legend/>
        <List>{data.map.map(c => <li key={c.key}><span><strong>{c.name}</strong> <Badge state={c.state}/></span>
          <small>Nivel {c.validatedLevel ?? '—'} · esperado {c.expected ?? '—'} · {c.evidenceCount} evidencias</small></li>)}</List>
      </Panel>
    </Two>
    <Two>
      <Panel title="Fortalezas documentadas">
        {data.strengths.length ? <List>{data.strengths.map(x => <li key={x.key}><strong>{x.name}</strong><small>{x.why}</small></li>)}</List> : <Notice>Aún no hay fortalezas con evidencia revisada.</Notice>}
      </Panel>
      <Panel title="Oportunidades de mejora">
        {data.opportunities.length ? <List>{data.opportunities.slice(0, 5).map(x => <li key={x.key}><span><strong>{x.name}</strong> <Badge state={x.state}/></span><small>{x.why}</small></li>)}</List> : <Notice>Sin brechas frente a tu puesto.</Notice>}
      </Panel>
    </Two>
    <Two>
      <Panel title="Recomendaciones de aprendizaje" note={"Sugerencias: no te inscriben ni asignan nada."}>
        {data.recommendations.length ? <List>{data.recommendations.map(r => <li key={r.competency}><strong>{r.activity ? r.activity.title : 'Pedir revisión'}</strong><small>{r.name} · {r.reason}</small></li>)}</List> : <Notice>Sin recomendaciones por ahora.</Notice>}
      </Panel>
      <Panel title="Plan de desarrollo">
        {data.plan.length ? data.plan.map(p => <div key={p.id}><small>Vence {p.dueAt.slice(0, 10)}{p.overdue ? ' · vencido' : ''}</small>
          <Bars items={p.goals.map(g => ({label: `${g.name} (${GOAL[g.status]})`, value: g.current, note: ''}))} unit="/4" max={4}/></div>) : <Notice>No tienes un plan de desarrollo activo.</Notice>}
      </Panel>
    </Two>
    <Panel title="Prisma · historia, decisiones y recuperación" note={"Resultados de simulación: describen tus decisiones en casos ficticios. No son desempeño laboral ni competencias validadas."}>
      <Cards items={[
        {label: 'Decisiones registradas', value: data.riskRecovery.decisions},
        {label: 'Decisiones que redujeron riesgo', value: data.riskRecovery.riskReducing},
        {label: 'Retrocesos recuperados', value: data.riskRecovery.setbacks ? `${data.riskRecovery.recovered}/${data.riskRecovery.setbacks}` : '—'},
        {label: 'Argumentación', value: data.argumentation.status === 'reviewed' ? `${data.argumentation.items.length} revisadas` : data.argumentation.status === 'pending_review' ? 'En revisión' : 'Sin rúbrica'},
      ]}/>
      <details><summary>Historial de decisiones y consecuencias observadas</summary>
        {data.decisions.items.length ? <List>{data.decisions.items.slice().reverse().slice(0, 20).map(d => <li key={`${d.attemptId}-${d.sequence}`}><strong>{d.scenario} · decisión {d.sequence}</strong>
          <small>{d.node} → {d.choice}{d.consequences.length ? ' · ' + d.consequences.map(c => `${c.metric} ${c.delta > 0 ? '+' : ''}${c.delta}`).join(', ') : ''}</small></li>)}</List> : <Notice>Aún no hay decisiones en Prisma.</Notice>}
      </details>
      {data.argumentation.items.length > 0 && <details><summary>Calidad de argumentación revisada</summary>
        <List>{data.argumentation.items.slice(0, 10).map(a => <li key={a.id}><strong>{a.reviewedAt.slice(0, 10)} · revisado por {a.reviewer === 'admin' ? 'administración' : 'líder'}</strong>
          <small>{Object.entries(a.scores).map(([k, v]) => `${k}: ${v}/4`).join(' · ')}{a.feedback ? ` — ${a.feedback}` : ''}</small></li>)}</List></details>}
      {data.seasons.items.length > 0 && <details open><summary>Temporadas Prisma Evolution</summary>
        <List>{data.seasons.items.map(x => <li key={x.attemptId}><strong>Mes {x.currentMonth} de 12 · {x.chaptersFinished} capítulos terminados</strong>
          <small>{x.monthsCompleted} meses completos · {x.crossChapterConsequences} consecuencias entre capítulos · {x.lessons} aprendizajes registrados</small></li>)}</List></details>}
      {data.narrative && <details><summary>Avance narrativo</summary><List>{data.narrative.chapters.map(c => <li key={c.chapter}><strong>Capítulo {c.chapter} · {c.title}</strong><small>{c.completed ? 'Completado' : c.unlocked ? 'Disponible' : 'Bloqueado'}</small></li>)}</List></details>}
    </Panel>
  </Root></LocalizedServer>;
}

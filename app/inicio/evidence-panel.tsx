import {DASHBOARD_WIDGET_LABELS as WIDGETS} from '../../lib/localization/dashboard-widget-labels';
import ReviewedComparison from '../components/reviewed-comparison';
import Link from 'next/link';
import {COMPETENCIES} from '../../lib/competency-matrix';
import {positionProgram} from '../../lib/position-curriculum';
import type {HomeInsights,HomeFilters} from '../../lib/home-insights';
import LocalizedContent from '../components/localization/server';
import ProgressVisuals from './progress-visuals';
import {dashboardAvailability,dashboardRetryHref} from '../../lib/dashboard-availability';
import DashboardWidgetLayout,{type DashboardWidget} from '../components/dashboard-widget-layout';
import { Select } from "../ui";

function formatDate(value:string|null,locale:string){return value?new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'America/Mexico_City'}).format(new Date(value)):'Sin fecha registrada';}
export default function EvidencePanel({data,view,filters={},base,locale='es-MX',accountKey,extraWidgets=[]}:{data:HomeInsights;view:'alumno'|'manager'|'empresa';filters?:HomeFilters;base:string;locale?:string;accountKey:string;extraWidgets?:DashboardWidget[]}) {
  const date=(value:string|null)=>formatDate(value,locale);
  const available=dashboardAvailability(data.errors);
  const self=view==='alumno',own=data.rows[0];
  const tasksHref=base?base+'/tasks':'/positions';
  const goals=data.goals,met=goals.filter(g=>g.met).length;
  const attention=data.rows.filter(p=>p.reasons.length);
  return <LocalizedContent>
    <section className="inicio-card inicio-evidence" aria-labelledby="evidence-heading">
      <div className="inicio-card-head"><h2 id="evidence-heading">{self?'Tus prioridades':'Formación y acompañamiento'}</h2><span className="inicio-pill none">{data.period}</span></div>
      <details className="gx-dashboard-filters"><summary>Filtros del panel</summary>
      <form action="/inicio" method="get" className="inicio-filters">
        <input type="hidden" name="vista" value={view}/>
        {!self&&<label>Equipo<Select label="Equipo" labelHidden name="equipo" defaultValue={filters.team??''} options={[{ id: "", label: "Todos los autorizados" }, ...data.teams.map((t) => ({ id: String(t.id), label: String(t.name) }))]} /></label>}
        <Select label="Periodo" name="periodo" defaultValue={filters.period??'all'} options={[{ id: "all", label: "Todo el historial" }, { id: "30", label: "Últimos 30 días" }, { id: "90", label: "Últimos 90 días" }]} />
        {!self&&<label>Programa / puesto<Select label="Programa / puesto" labelHidden name="programa" defaultValue={filters.program??''} options={[{ id: "", label: "Todos" }, ...data.programs.map((p) => ({ id: String(p), label: String(positionProgram(p)?.title??p) }))]} /></label>}
        <label>Competencia<Select label="Competencia" labelHidden name="competencia" defaultValue={filters.competency??''} options={[{ id: "", label: "Todas" }, ...Object.entries(COMPETENCIES).map(([key,name]) => ({ id: String(key), label: String(name) }))]} /></label>
        <button className="inicio-btn" type="submit">Aplicar filtros</button>
      </form>
      <p className="inicio-muted">El periodo filtra las asignaciones y los planes por fecha de creación, y la evolución por fecha de corte. El avance muestra su estado actual; las competencias usan la evidencia acumulada hasta hoy.</p>
      </details>
      <p className="inicio-muted">Consulta actualizada: <time dateTime={data.readAt}>{date(data.readAt)}</time>. {self?'Última evidencia: '+date(own?.updatedAt??null):'Solo personas y equipos autorizados.'}</p>
      {data.errors.length>0&&<div className="inicio-notice" role="status"><strong>Error de lectura parcial.</strong><p>No están disponibles todas las fuentes. Los indicadores afectados muestran «No disponible»; vuelve a cargar para reintentar.</p><Link prefetch={false} href={dashboardRetryHref(view,filters)}>Volver a cargar</Link></div>}
    </section>
    <DashboardWidgetLayout defaultExpanded={self?[]:['charts']} account={accountKey} scope={view+':'+(data.organizationId??'personal')} widgets={[
      ...extraWidgets,
      {id:'priorities',title:WIDGETS.priorities,content:<section className="inicio-card">
      <div className="inicio-kpis">
        <div className="inicio-kpi"><span className="inicio-kpi-label">Actividades asignadas</span><strong className="inicio-kpi-value">{!available.progress?'—':`${data.completed}/${data.total}`}</strong><span>{!available.progress?'No disponible':self?(own?.state==='not_started'?'Sin iniciar':own?.state==='unassigned'?'Sin asignaciones':own?.state==='error'?'No disponible':`${own?.percent??'—'}% completado`):`${data.measured} de ${data.assigned} personas con avance disponible`}</span></div>
        <div className="inicio-kpi"><span className="inicio-kpi-label">Objetivos aceptados</span><strong className="inicio-kpi-value">{!available.goals?'—':`${met}/${goals.length}`}</strong><span>{!available.goals?'No disponible':goals.length?'Cumplidos / acordados':'Sin objetivos aceptados'}</span></div>
        <div className="inicio-kpi"><span className="inicio-kpi-label">Actividades vencidas</span><strong className="inicio-kpi-value">{!available.progress?'—':data.overdue}</strong><span>Sin completar al momento de la consulta</span></div>
      </div>
      {self?<>
        <h3>Siguiente acción</h3>
        {own?.pending[0]&&!!available.progress?<div className="inicio-tag"><div><strong translate="no">{own.pending[0].title}</strong><p>Fecha límite: {date(own.pending[0].due_at)}</p></div><Link prefetch={false} className="inicio-btn" href={tasksHref}>Abrir actividad pendiente</Link></div>:<p>{!available.progress?'No pudimos consultar las actividades pendientes.':data.total?'No hay pendientes disponibles en este filtro.':'Aún no hay actividades asignadas en este periodo. Puedes continuar tu ruta.'}</p>}
        <h3>Objetivos y próximos vencimientos</h3>
        {available.goals&&goals.length?<ul className="inicio-list">{goals.map(g=><li key={g.planId+g.key}><div className="inicio-stack"><strong>{COMPETENCIES[g.key]}</strong><span>{g.met?'Objetivo cumplido':g.level===0?'Evidencia insuficiente para confirmar el objetivo':'En progreso'} · {g.level}/4 → {g.target}/4</span><small>Fecha objetivo: {date(g.due_at)}</small></div></li>)}</ul>:<p className="inicio-muted">{!available.goals?'No pudimos consultar tus objetivos de desarrollo.':'No hay un plan de desarrollo aceptado en este periodo.'}</p>}
        <Link prefetch={false} href="/dashboard?view=learning">Ver competencias y plan de desarrollo</Link>
      </>:<>
        <h3>Personas que requieren acompañamiento</h3>
        <p className="inicio-muted">Las recomendaciones orientan formación y apoyo. No son decisiones laborales automáticas.</p>
        {attention.length?<ul className="inicio-list">{attention.map(p=><li key={p.user_id}><div className="inicio-stack"><strong translate="no">{p.display_name}</strong>{p.overdue.length>0&&<span>{p.overdue.length} actividades vencidas</span>}{p.gaps.map(g=><span key={g.key}>{g.name}: {g.level}/4 → {g.expected}/4 · {g.count} evidencias</span>)}<small>Revisen la evidencia y acuerden prioridad y apoyo.</small></div><Link prefetch={false} className="inicio-btn ghost" href={base+'/person/'+encodeURIComponent(p.user_id)}>Ver plan y detalle</Link></li>)}</ul>:<p>{data.errors.length?'No se puede confirmar la ausencia de necesidades de apoyo mientras falten fuentes.':'No hay atrasos ni brechas suficientemente respaldadas en este filtro.'}</p>}
      </>}
      </section>},
      {id:'charts',title:WIDGETS.charts,content:<><ProgressVisuals data={data} self={self} locale={locale}/>{self&&own&&<ReviewedComparison report={own.comparison} locale={locale} unavailable={!available.evidence}/>}</>},
      ...(view==='empresa'?[{id:'teams',title:WIDGETS.teams,content:(<section className="inicio-card"><h2>Resumen por equipos</h2><p>Participación: personas con al menos un registro de actividad / integrantes visibles. Un registro no equivale a finalizar.</p><div className="inicio-table" role="region" aria-label="Resumen por equipos" tabIndex={0}><table><thead><tr><th scope="col">Equipo</th><th scope="col">Participación</th><th scope="col">Avance promedio</th><th scope="col">Brechas medidas</th></tr></thead><tbody>{data.groups.map(g=><tr key={g.id}><th scope="row">{g.name}</th><td>{!available.progress?'—':`${g.active}/${g.people}`}</td><td>{!available.progress?'No disponible':<>{g.percent===null?'Sin medición':`${g.percent}%`} · {g.measured}/{g.assigned} con datos</>}</td><td>{!available.evidence?'—':g.gaps}</td></tr>)}</tbody></table></div>{!data.groups.length&&<p>{!available.teams?'No se pudieron consultar los equipos.':'Sin equipos visibles para estos filtros.'}</p>}</section>)}]:[]),
      {id:'skills',title:WIDGETS.skills,content:(<section className="inicio-card"><h2>{self?'Evolución de tus competencias':'Matriz de competencias y objetivos'}</h2><p className="inicio-muted">Nivel validado de 0 a 4 frente al esperado del perfil vigente. Menos de tres evidencias válidas significa evidencia insuficiente, no bajo desempeño.</p>
      {self?<div className="inicio-timeline">{own?.timeline.map(point=><div key={point.at}><time dateTime={point.at}>{date(point.at)}</time><strong>{!available.evidence?'No disponible':point.level===null?'Evidencia insuficiente':`${point.level}/4`}</strong><small>{available.evidence?point.count:'—'} competencias con evidencia suficiente</small></div>)}</div>:<div className="inicio-table" role="region" aria-label="Matriz de competencias y objetivos" tabIndex={0}><table><caption>Nivel actual / esperado; solo competencias con evidencia suficiente</caption><thead><tr><th scope="col">Persona</th><th scope="col">Avance</th><th scope="col">Objetivos</th><th scope="col">Competencias</th></tr></thead><tbody>{data.rows.map(p=><tr key={p.user_id}><th scope="row"><Link prefetch={false} href={base+'/person/'+encodeURIComponent(p.user_id)} translate="no">{p.display_name}</Link></th><td>{!available.progress?'No disponible':p.state==='error'?'No disponible':p.state==='unassigned'?'Sin asignaciones':p.state==='not_started'?'Sin iniciar':`${p.percent}%`}{available.progress&&<> · {p.completed}/{p.total}</>}</td><td>{!available.goals?'No disponible':`${p.goals.filter(g=>g.met).length}/${p.goals.length}`}</td><td>{!available.evidence?'No disponible':p.competencies.filter(c=>c.count>=3).length?p.competencies.filter(c=>c.count>=3).map(c=><p key={c.key}>{c.name}: {c.level}/{c.expected??'—'} · {c.count} evidencias</p>):'Evidencia insuficiente'}</td></tr>)}</tbody></table></div>}
      {self&&<p className="inicio-muted">Media de niveles validados en cada corte, con la rúbrica y el perfil vigentes. No es un porcentaje del curso. Los cortes sin evidencia suficiente se muestran sin valor.</p>}
      <details><summary>Cómo se calculan estos indicadores</summary><ul><li>Avance: actividades asignadas completadas / asignaciones únicas. El promedio de equipo incluye solo personas con asignaciones y lectura válida.</li><li>Objetivos: metas de planes aceptados cuyo nivel se acredita con al menos tres evidencias válidas, según el cálculo compartido de competencias.</li><li>Brechas: nivel validado menor al esperado del perfil vigente, con al menos tres evidencias. Las autoevaluaciones no acreditan fortalezas ni brechas.</li><li>Fuentes: learning_assignments, learning_evidence, learning_evidence_history, learning_job_profiles y learning_development_plans, bajo los permisos de la sesión.</li></ul></details>
    </section>)},
    ].sort((a,b)=>self?0:a.id==='charts'?-1:b.id==='charts'?1:0)}/>
  </LocalizedContent>;
}

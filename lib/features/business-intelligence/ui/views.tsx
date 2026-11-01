import s from './bi.module.css';
import {Form, Empty, Table, Bars, ActionsPanel} from './shell';
import {errorAnalysis, teamTrend} from '../domain/quality';
import {COMPETENCIES, LEVEL_LABELS, matchProfile} from '../domain/talent';
import {beforeAfter, bottlenecks, repetitive} from '../domain/process';
import {prioritize, monthlyTrend, FEEDBACK_KINDS, FEEDBACK_STATES} from '../domain/voice';
import {SERVICE_CATALOG, findService, projectProgress} from '../domain/services';
import type {Capability} from '../domain/contract';
type P = {org: string; data: any; caps: Capability[]; members: {user_id: string; display_name: string}[]; actorId: string};
const name = (m: P['members'], id: string | null) => m.find(x => x.user_id === id)?.display_name ?? '—';
const Lvl = ({l}: {l: string}) => <span className={`${s.badge} ${l === 'high' ? s.high : l === 'medium' ? s.medium : s.low}`}>{({high: 'Alto', medium: 'Medio', low: 'Bajo', insufficient_data: 'Datos insuficientes'} as any)[l] ?? l}</span>;
const MemberSelect = ({members, name: n, label}: {members: P['members']; name: string; label: string}) => <label>{label}<select name={n}><option value="">—</option>{members.map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label>;
const Export = ({org, module}: {org: string; module: string}) => <a href={`/api/business-intel/${org}/export?module=${module}`} className={s.muted}>Exportar CSV (controlado y auditado)</a>;

export function QualityView({org, data, caps, members, actorId}: P) {
 const write = caps.includes('quality.write');
 const audits = data.audits as any[]; const done = audits.filter(a => a.score !== null);
 const avg = done.length ? Math.round(done.reduce((x, a) => x + Number(a.score), 0) / done.length * 10) / 10 : null;
 const errors = errorAnalysis(audits); const trend = teamTrend(audits.map(a => ({team: a.team || 'Sin equipo', score: a.score === null ? null : Number(a.score), audited_at: a.audited_at})));
 return <div className={s.grid}>
  <section className={s.card}><h2>Calidad promedio</h2><p className={s.kpi}>{avg ?? '—'}</p><p className={s.muted}>{done.length} auditorías calificadas · {audits.filter(a => a.state === 'appealed').length} apelaciones abiertas</p>{write && <Export org={org} module="quality"/>}</section>
  <section className={s.card}><h2>Análisis de errores</h2>{errors.length ? <Bars items={errors.slice(0, 8).map(e => ({label: e.key, value: e.count, max: errors[0].count}))}/> : <Empty>Sin criterios bajo 60 aún.</Empty>}</section>
  <section className={s.card}><h2>Tendencia por equipo</h2>{trend.length ? <Table cols={['Equipo', 'Mes', 'Promedio', 'N']} rows={trend.map(t => [t.team, t.month, t.average, t.audits])}/> : <Empty>Sin datos.</Empty>}</section>
  {write && <section className={s.card}><h2>Plantilla configurable</h2><Form org={org} action="quality.template.create" label="Crear plantilla"><label>Nombre<input name="name" required minLength={3}/></label>
   <label>Criterios (JSON: key, label, weight, critical)<textarea name="criteria" rows={5} required defaultValue={'[{"key":"saludo","label":"Saludo y empatía","weight":20},{"key":"diagnostico","label":"Diagnóstico correcto","weight":40,"critical":true},{"key":"cierre","label":"Cierre y documentación","weight":40}]'}/></label></Form></section>}
  {write && (data.templates as any[]).filter(t => t.active).map(t => <section key={t.id} className={s.card}><h2>Evaluar con “{t.name}”</h2>
   <Form org={org} action="quality.audit.create" label="Registrar auditoría"><input type="hidden" name="template_id" value={t.id}/>
    <label>Tipo<select name="subject_type"><option value="ticket">Ticket</option><option value="conversation">Conversación autorizada</option><option value="service">Servicio</option></select></label>
    <label>Referencia (ticket / conversación)<input name="subject_ref" required maxLength={120}/></label>
    <label className={s.inline}><input type="checkbox" name="consent_confirmed"/> Conversación con autorización registrada</label>
    <MemberSelect members={members} name="agent_id" label="Persona evaluada"/><label>Equipo<input name="team" maxLength={80}/></label>
    {(t.criteria as any[]).map(c => <label key={c.key}>{c.label} ({c.weight}%{c.critical ? ', crítico' : ''}) — 0-100, -1 = N/A<input name={'score_' + c.key} type="number" min={-1} max={100} required/></label>)}
    <label>Evidencia<textarea name="evidence" maxLength={4000}/></label></Form></section>)}
  {write && !data.templates.length && <section className={s.card}><Empty>Crea una plantilla para empezar a auditar.</Empty></section>}
  <section className={s.card} style={{gridColumn: '1/-1'}}><h2>Historial de auditorías</h2>{audits.length ? <Table cols={['Fecha', 'Referencia', 'Equipo', 'Puntaje', 'Estado', 'Revisión']} rows={audits.map(a => [a.audited_at.slice(0, 10), `${a.subject_type}: ${a.subject_ref}`, a.team || '—', a.score ?? 'N/A' + (a.critical_failed?.length ? ' (crítico)' : ''), a.state,
   a.state === 'completed' && (a.agent_id === actorId || write) ? <Form key="ap" org={org} action="quality.audit.appeal" label="Apelar"><input type="hidden" name="id" value={a.id}/><textarea name="appeal_reason" required minLength={10} aria-label="Motivo"/></Form>
   : a.state === 'appealed' && caps.includes('quality.review') && a.auditor_id !== actorId ? <Form key="rv" org={org} action="quality.audit.review" label="Resolver"><input type="hidden" name="id" value={a.id}/><input name="revised_score" type="number" min={0} max={100} placeholder="Puntaje revisado" aria-label="Puntaje revisado"/><textarea name="review_note" required minLength={5} aria-label="Nota"/></Form>
   : a.appeal_reason ? <span className={s.muted}>{a.review_note || 'Pendiente'}</span> : '—'])}/> : <Empty>Sin auditorías registradas.</Empty>}</section>
  {write && <ActionsPanel org={org} module="quality" actions={data.actions} resourceOptions={audits.slice(0, 50).map(a => ({id: a.id, label: a.subject_ref}))}/>}
  <section className={s.card}><h2>Vinculación con formación</h2><p className={s.muted}>Los criterios con errores recurrentes se pueden vincular a la Academia mediante una acción correctiva. La asignación automática de cursos queda como propuesta de integración (ver docs).</p></section>
 </div>;
}

export function HealthView({org, data, caps, members}: P) {
 const write = caps.includes('health.write');
 const latest = new Map<string, any>(); for (const sn of data.snapshots) if (!latest.has(sn.account_id)) latest.set(sn.account_id, sn);
 const accounts = (data.accounts as any[]).map(a => ({...a, snap: latest.get(a.id)}));
 const count = (l: string) => accounts.filter(a => a.snap?.level === l).length;
 return <div className={s.grid}>
  <section className={s.card}><h2>Cuentas</h2><p className={s.kpi}>{accounts.length}</p><div className={s.inline}><Lvl l="high"/>{count('high')}<Lvl l="medium"/>{count('medium')}<Lvl l="low"/>{count('low')}<Lvl l="insufficient_data"/>{count('insufficient_data')}</div>
   <p className={s.muted}>Puntuación de riesgo basada en reglas explicables con los datos registrados. No es una predicción.</p>{write && <Export org={org} module="health"/>}</section>
  <section className={s.card}><h2>Alertas</h2>{accounts.filter(a => a.snap?.level === 'high' || a.snap?.level === 'insufficient_data').length ? <ul>{accounts.filter(a => a.snap?.level === 'high' || a.snap?.level === 'insufficient_data').map(a => <li key={a.id}>{a.name}: <Lvl l={a.snap.level}/> {(a.snap.factors?.missing ?? []).length ? `faltan: ${a.snap.factors.missing.join(', ')}` : ''}</li>)}</ul> : <Empty>Sin alertas.</Empty>}</section>
  {write && <section className={s.card}><h2>Registrar cuenta</h2><Form org={org} action="health.account.create"><label>Nombre<input name="name" required minLength={2}/></label><label>Segmento<input name="segment"/></label>
   <MemberSelect members={members} name="account_manager_id" label="Account Manager"/><label>Renovación<input name="renewal_on" type="date"/></label>
   <label>Relación<select name="relationship"><option value="strong">Fuerte</option><option value="stable">Estable</option><option value="strained">Tensa</option><option value="critical">Crítica</option></select></label>
   <label>Satisfacción (1-5)<input name="satisfaction" type="number" min={1} max={5} step={0.1}/></label></Form></section>}
  <section className={s.card} style={{gridColumn: '1/-1'}}><h2>Dashboard de cuentas</h2>{accounts.length ? <Table cols={['Cuenta', 'AM', 'Renovación', 'Riesgo', 'Factores', 'Actualizar']} rows={accounts.map(a => [<>{a.name}{a.is_sample && <span className={s.badge}>muestra</span>}</>, name(members, a.account_manager_id), a.renewal_on ?? '—',
   a.snap ? <><Lvl l={a.snap.level}/> {a.snap.risk ?? ''} <span className={s.muted}>cobertura {a.snap.coverage}%</span></> : '—',
   <ul key="f" className={s.muted}>{(a.snap?.factors?.factors ?? []).map((f: any) => <li key={f.key}>{f.label}: {f.risk ?? 'sin dato'} (peso {f.weight})</li>)}</ul>,
   write ? <div key="w"><Form org={org} action="health.account.update" label="Actualizar"><input type="hidden" name="id" value={a.id}/><select name="relationship" defaultValue={a.relationship} aria-label="Relación"><option value="strong">Fuerte</option><option value="stable">Estable</option><option value="strained">Tensa</option><option value="critical">Crítica</option></select><input name="satisfaction" type="number" min={1} max={5} step={0.1} defaultValue={a.satisfaction ?? ''} aria-label="Satisfacción"/><input name="renewal_on" type="date" defaultValue={a.renewal_on ?? ''} aria-label="Renovación"/></Form>
    <Form org={org} action="health.event.create" label="Agregar"><input type="hidden" name="account_id" value={a.id}/><select name="kind" aria-label="Tipo"><option value="incident">Incidencia</option><option value="commitment">Compromiso</option><option value="note">Nota</option></select><input name="title" required minLength={3} placeholder="Título" aria-label="Título"/><select name="severity" aria-label="Severidad"><option value="low">Baja</option><option value="medium">Media</option><option value="high">Alta</option></select><input name="due_on" type="date" aria-label="Vence"/></Form></div> : ''])}/> : <Empty>Registra la primera cuenta para comenzar el seguimiento.</Empty>}</section>
  <section className={s.card}><h2>Incidencias y compromisos abiertos</h2>{(data.events as any[]).filter(e => e.status === 'open').length ? <Table cols={['Cuenta', 'Tipo', 'Título', 'Vence', '']} rows={(data.events as any[]).filter(e => e.status === 'open').map(e => [accounts.find(a => a.id === e.account_id)?.name, e.kind, e.title, e.due_on ?? '—', write ? <Form key="c" org={org} action="health.event.close" label="Cerrar"><input type="hidden" name="id" value={e.id}/></Form> : ''])}/> : <Empty>Nada abierto.</Empty>}</section>
  <section className={s.card}><h2>Histórico de salud</h2>{data.snapshots.length ? <Table cols={['Fecha', 'Cuenta', 'Nivel', 'Riesgo']} rows={(data.snapshots as any[]).slice(0, 30).map(sn => [sn.computed_at.slice(0, 16).replace('T', ' '), accounts.find(a => a.id === sn.account_id)?.name, <Lvl key="l" l={sn.level}/>, sn.risk ?? '—'])}/> : <Empty>Sin histórico.</Empty>}</section>
  {write && <ActionsPanel org={org} module="health" actions={data.actions} resourceOptions={accounts.map(a => ({id: a.id, label: a.name}))}/>}
 </div>;
}

export function TalentView({org, data, caps, members, actorId}: P) {
 const write = caps.includes('talent.write'); const positions = data.positions as any[];
 const mine = (data.profiles as any[]).find(p => p.user_id === actorId);
 const comps = Object.entries(COMPETENCIES);
 return <div className={s.grid}>
  <section className={s.card}><h2>Principios</h2><p className={s.muted}>Las recomendaciones son explicables y orientativas. Ninguna decisión laboral se toma automáticamente: cada revisión la registra una persona, y solo para quien autorizó revisiones de movilidad. Las competencias usan la matriz de Garciloga Skills (niveles 0-4).</p></section>
  <section className={s.card}><h2>Mi perfil profesional</h2><Form org={org} action="talent.profile.save"><label>Puesto actual<input name="current_title" defaultValue={mine?.current_title ?? ''}/></label>
   <label>Puesto objetivo<select name="target_position_id" defaultValue={mine?.target_position_id ?? ''}><option value="">—</option>{positions.filter(p => p.open).map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
   {comps.map(([k, l]) => <label key={k}>{l}<select name={'level_' + k} defaultValue={mine?.competencies?.[k] ?? ''}><option value="">Sin evidencia</option>{LEVEL_LABELS.map((x, i) => <option key={i} value={i}>{i} · {x}</option>)}</select></label>)}
   <label className={s.inline}><input type="checkbox" name="mobility_consent" defaultChecked={mine?.mobility_consent}/> Autorizo revisiones de movilidad interna</label></Form>
   {mine?.target_position_id && (() => { const p = positions.find(x => x.id === mine.target_position_id); if (!p) return null; const m = matchProfile(mine.competencies, p.requirements); return <><h3>Brechas hacia {p.title}: {m.fit}%</h3><ul>{m.explanation.map(e => <li key={e}>{e}</li>)}</ul></>; })()}</section>
  <section className={s.card}><h2>Oportunidades (puestos y proyectos)</h2>{positions.length ? <ul>{positions.map(p => <li key={p.id}><strong>{p.title}</strong> <span className={s.badge}>{p.kind === 'project' ? 'Proyecto' : 'Puesto'}</span><br/><span className={s.muted}>{(p.requirements as any[]).map(r => `${(COMPETENCIES as any)[r.competency]} ≥ ${r.level}${r.essential ? '*' : ''}`).join(' · ')}</span></li>)}</ul> : <Empty>No hay oportunidades publicadas.</Empty>}</section>
  {write && <section className={s.card}><h2>Publicar puesto o proyecto</h2><Form org={org} action="talent.position.create"><label>Título<input name="title" required minLength={2}/></label><label>Tipo<select name="kind"><option value="position">Puesto</option><option value="project">Proyecto interno</option></select></label>
   <label>Requisitos (JSON: competency, level 1-4, essential)<textarea name="requirements" rows={4} required defaultValue={'[{"competency":"communication","level":3,"essential":true},{"competency":"data","level":2}]'}/></label><p className={s.muted}>Claves: {Object.keys(COMPETENCIES).join(', ')}</p></Form></section>}
  {write && <section className={s.card} style={{gridColumn: '1/-1'}}><h2>Panel empresarial de talento</h2>{positions.length && data.profiles.length ? <Table cols={['Persona', 'Oportunidad', 'Ajuste', 'Brechas principales', 'Preparación', 'Revisión humana']} rows={(data.profiles as any[]).filter(p => p.mobility_consent).flatMap(p => positions.filter(x => x.open).map(pos => { const m = matchProfile(p.competencies, pos.requirements); return [name(members, p.user_id), pos.title, m.fit + '%', m.gaps.slice(0, 3).map(g => `${g.label} (+${g.gap})`).join(', ') || 'Sin brechas', m.ready ? 'Preparada' : 'En desarrollo',
   <Form key="r" org={org} action="talent.match.review" label="Registrar"><input type="hidden" name="user_id" value={p.user_id}/><input type="hidden" name="position_id" value={pos.id}/><select name="decision" aria-label="Decisión"><option value="recommend_development">Plan de desarrollo</option><option value="discuss_mobility">Conversar movilidad</option><option value="not_now">No por ahora</option></select><input name="note" placeholder="Nota" aria-label="Nota"/></Form>]; }))}/> : <Empty>Se requieren oportunidades publicadas y perfiles con autorización de movilidad.</Empty>}</section>}
  <section className={s.card}><h2>Historial de desarrollo</h2>{data.reviews.length ? <Table cols={['Fecha', 'Persona', 'Oportunidad', 'Ajuste', 'Decisión']} rows={(data.reviews as any[]).map(r => [r.created_at.slice(0, 10), name(members, r.user_id), positions.find(p => p.id === r.position_id)?.title ?? '—', r.fit + '%', r.decision])}/> : <Empty>Sin revisiones.</Empty>}</section>
 </div>;
}

export function ProcessView({org, data, caps}: P) {
 const write = caps.includes('process.write'); const procs = data.processes as any[];
 const actions = data.actions as any[];
 return <div className={s.grid}>
  <section className={s.card}><h2>Fuentes de datos</h2><p className={s.muted}>Registros propios e importaciones CSV validadas. Adaptador de Business Operations: <span className={s.badge}>no conectado</span> (integración posterior).</p>{write && <Export org={org} module="process"/>}</section>
  {write && <section className={s.card}><h2>Nuevo proceso</h2><Form org={org} action="process.create"><label>Nombre<input name="name" required minLength={3}/></label><label className={s.inline}><input type="checkbox" name="lower_is_better" defaultChecked/> Menor es mejor</label></Form></section>}
  {procs.length === 0 && <section className={s.card}><Empty>Registra un proceso para comenzar.</Empty></section>}
  {procs.map(p => { const pm = (data.metrics as any[]).filter(m => m.process_id === p.id).map(m => ({...m, value: Number(m.value)}));
   const metricsNames = [...new Set(pm.map(m => m.metric))]; const bn = bottlenecks(pm.filter(m => m.stage).map(m => ({stage: m.stage, cycle_minutes: m.value})));
   const rep = repetitive((data.causes as any[]).filter(c => c.process_id === p.id));
   const done = actions.filter(a => a.resource_id === p.id && a.status === 'done' && a.metric);
   return <section key={p.id} className={s.card}><h2>{p.name}</h2>
    {metricsNames.length ? <Table cols={['Métrica', 'Muestras', 'Último', 'Promedio']} rows={metricsNames.map(n => { const v = pm.filter(m => m.metric === n); return [n, v.length, v[0].value, Math.round(v.reduce((a, b) => a + b.value, 0) / v.length * 100) / 100]; })}/> : <Empty>Sin métricas.</Empty>}
    <h3>Cuellos de botella</h3>{bn.length ? <ul>{bn.map(b => <li key={b.stage}>{b.stage}: {b.average} min ({b.ratio}× media)</li>)}</ul> : <Empty>No detectados con los datos actuales.</Empty>}
    <h3>Incidencias repetitivas</h3>{rep.length ? <ul>{rep.map(r => <li key={r.category}>{r.category}: {r.count}</li>)}</ul> : <Empty>Ninguna con 3+ repeticiones.</Empty>}
    <h3>Antes / después</h3>{done.length ? <ul>{done.map(a => { const r = beforeAfter(pm, a.metric, a.updated_at.slice(0, 10), p.lower_is_better); return <li key={a.id}>{a.title}: {r.before ?? '—'} → {r.after ?? '—'} {r.changePct !== null && <span className={`${s.badge} ${r.improved ? s.low : s.high}`}>{r.changePct}%</span>}</li>; })}</ul> : <Empty>Completa una mejora con métrica para comparar.</Empty>}
    {write && <details><summary>Registrar datos</summary>
     <Form org={org} action="process.metric.add" label="Agregar métrica"><input type="hidden" name="process_id" value={p.id}/><label>Métrica<input name="metric" required pattern="[a-z0-9_]{2,60}"/></label><label>Valor<input name="value" type="number" step="any" required/></label><label>Periodo<input name="period_start" type="date" required/></label><label>Etapa (opcional)<input name="stage"/></label></Form>
     <Form org={org} action="process.metric.import" label="Importar CSV"><input type="hidden" name="process_id" value={p.id}/><label>CSV (metric,value,period_start)<textarea name="csv" rows={4} required/></label></Form>
     <Form org={org} action="process.rootcause.add" label="Registrar incidencia"><input type="hidden" name="process_id" value={p.id}/><label>Categoría<input name="category" required/></label><label>Descripción<textarea name="description" required/></label><label>Causa raíz<textarea name="root_cause"/></label></Form></details>}
   </section>; })}
  {write && <ActionsPanel org={org} module="process" actions={actions} resourceOptions={procs.map(p => ({id: p.id, label: p.name}))}/>}
 </div>;
}

export function VoiceView({org, data, caps}: P) {
 const write = caps.includes('voice.write'); const fb = data.feedback as any[];
 const pri = prioritize(fb.map(f => ({theme: f.theme, impact: f.impact, account_id: f.account_id})));
 const trend = monthlyTrend(fb);
 return <div className={s.grid}>
  <section className={s.card}><h2>Enviar feedback</h2><Form org={org} action="voice.feedback.submit" label="Enviar"><label>Tipo<select name="kind">{FEEDBACK_KINDS.map(k => <option key={k} value={k}>{k}</option>)}</select></label><label>Comentario<textarea name="body" required minLength={3} maxLength={4000}/></label><label>Calificación (1-5)<input name="rating" type="number" min={1} max={5}/></label>
   {write && <><label>Cliente<select name="account_id"><option value="">—</option>{(data.accounts as any[]).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Ticket autorizado<input name="ticket_ref"/></label><label>Impacto (1-5)<input name="impact" type="number" min={1} max={5} defaultValue={3}/></label><label>Tema manual (opcional)<input name="theme"/></label></>}</Form></section>
  {write && <section className={s.card}><h2>Panel de oportunidades de mejora</h2>{pri.length ? <Table cols={['Tema', 'Menciones', 'Impacto', 'Cuentas', 'Prioridad']} rows={pri.map(p => [p.theme, p.count, p.avgImpact, p.accounts, p.priority])}/> : <Empty>Sin feedback.</Empty>}<p className={s.muted}>Prioridad = menciones × impacto promedio × (1 + cuentas vinculadas).</p><Export org={org} module="voice"/></section>}
  {write && <section className={s.card}><h2>Reglas de clasificación</h2>{data.rules.length ? <ul>{(data.rules as any[]).map(r => <li key={r.id}><strong>{r.theme}</strong>: {r.keywords.join(', ')}</li>)}</ul> : <Empty>Sin reglas: la clasificación será manual.</Empty>}
   <Form org={org} action="voice.rule.save" label="Guardar regla"><label>Tema<input name="theme" required pattern="[a-z0-9_]{2,40}"/></label><label>Palabras clave (separadas por coma)<input name="keywords" required/></label></Form></section>}
  {write && <section className={s.card}><h2>Tendencias</h2>{trend.length ? <Table cols={['Mes', 'Tema', 'Menciones']} rows={trend.map(t => [t.month, t.theme, t.count])}/> : <Empty>Sin datos.</Empty>}</section>}
  <section className={s.card} style={{gridColumn: '1/-1'}}><h2>{write ? 'Bandeja de feedback' : 'Mis envíos'}</h2>{fb.length ? <Table cols={['Fecha', 'Tipo', 'Comentario', 'Tema', 'Estado', '']} rows={fb.map(f => [f.created_at.slice(0, 10), f.kind, f.body.slice(0, 160), f.theme ? `${f.theme} (${f.theme_source})` : '—', f.status,
   write ? <Form key="t" org={org} action="voice.feedback.triage" label="Actualizar"><input type="hidden" name="id" value={f.id}/><select name="status" defaultValue={f.status} aria-label="Estado">{FEEDBACK_STATES.map(x => <option key={x}>{x}</option>)}</select><input name="theme" placeholder="Tema" aria-label="Tema"/><input name="impact" type="number" min={1} max={5} defaultValue={f.impact} aria-label="Impacto"/></Form> : ''])}/> : <Empty>Sin feedback registrado.</Empty>}</section>
  {write && <ActionsPanel org={org} module="voice" actions={data.actions}/>}
 </div>;
}

export function ServicesView({org, data, caps}: P) {
 const manage = caps.includes('services.manage'), approve = caps.includes('services.approve');
 const quotes = data.quotes as any[], ms = data.milestones as any[]; const t = new Date().toISOString().slice(0, 10);
 const usd = (c: number) => (c / 100).toLocaleString('es-MX', {style: 'currency', currency: 'USD'});
 return <div className={s.grid}>
  <section className={s.card} style={{gridColumn: '1/-1'}}><h2>Catálogo de servicios profesionales</h2><p className={s.muted}>Precios de referencia; la cotización final se emite tras el diagnóstico. No se realizan cobros desde este portal.</p>
   <div className={s.grid}>{SERVICE_CATALOG.map(sv => <article key={sv.key} className={s.card}><h3>{sv.title}</h3><p>{sv.summary}</p><p className={s.muted}>Desde {usd(sv.basePriceUsd * 100)} · ~{sv.baseDays} días</p>
    {caps.includes('services.request') && <details><summary>Solicitar</summary><Form org={org} action="services.request" label="Enviar solicitud"><input type="hidden" name="service_key" value={sv.key}/>{sv.diagnostic.map((q, i) => <label key={q}>{q}<input name={'diag_' + i} required maxLength={500}/></label>)}<label>Notas<textarea name="notes"/></label></Form></details>}</article>)}</div></section>
  <section className={s.card} style={{gridColumn: '1/-1'}}><h2>Solicitudes y proyectos</h2>{data.requests.length ? (data.requests as any[]).map(r => { const sv = findService(r.service_key); const q = quotes.filter(x => x.request_id === r.id); const open = q.find(x => x.status === 'proposed'); const m = ms.filter(x => x.request_id === r.id); const pr = projectProgress(m, t);
   return <article key={r.id} className={s.card} style={{marginBottom: 12}}><h3>{sv?.title} <span className={s.badge}>{r.state}</span></h3>
    <p className={s.muted}>Solicitado {r.created_at.slice(0, 10)} · Avance {pr.pct}%{pr.overdue ? ` · ${pr.overdue} vencido(s)` : ''}</p>
    <details><summary>Diagnóstico inicial</summary><ul>{Object.entries(r.diagnostic ?? {}).map(([k, v]) => <li key={k}>{k}: {String(v)}</li>)}</ul></details>
    {q.length > 0 && <Table cols={['Cotización', 'Total', 'Días', 'Estado', 'Facturación']} rows={q.map(x => [x.created_at.slice(0, 10), usd(x.total_cents), x.estimated_days, x.status, x.billing_status])}/>}
    {open && approve && <Form org={org} action="services.quote.decide" label="Registrar decisión"><input type="hidden" name="quote_id" value={open.id}/><select name="decision" aria-label="Decisión"><option value="approved">Aprobar propuesta</option><option value="rejected">Rechazar</option></select></Form>}
    {m.length > 0 && <Table cols={['Entregable / hito', 'Tipo', 'Vence', 'Estado', '']} rows={m.map(x => [x.document_url ? <a key="d" href={x.document_url} rel="noopener noreferrer" target="_blank">{x.title}</a> : x.title, x.kind, x.due_on ?? '—', x.status, manage && x.status !== 'done' ? <Form key="d" org={org} action="services.milestone.done" label="Completar"><input type="hidden" name="id" value={x.id}/></Form> : ''])}/>}
    {manage && <details><summary>Gestionar</summary>
     <Form org={org} action="services.move" label="Cambiar estado"><input type="hidden" name="id" value={r.id}/><select name="state" aria-label="Estado"><option value="diagnosing">Diagnóstico</option><option value="in_progress">En ejecución</option><option value="delivered">Entregado</option><option value="closed">Cerrado</option><option value="cancelled">Cancelado</option></select></Form>
     <Form org={org} action="services.quote" label="Emitir cotización"><input type="hidden" name="request_id" value={r.id}/><label>Multiplicador de alcance (0.5-5)<input name="scope" type="number" step="0.1" min={0.5} max={5} defaultValue={1}/></label><label>Descuento %<input name="discount" type="number" min={0} max={30} defaultValue={0}/></label></Form>
     <Form org={org} action="services.milestone.add" label="Agregar hito"><input type="hidden" name="request_id" value={r.id}/><label>Título<input name="title" required minLength={3}/></label><label>Tipo<select name="kind"><option value="milestone">Hito</option><option value="deliverable">Entregable</option><option value="report">Reporte al cliente</option></select></label><label>Vence<input name="due_on" type="date"/></label><label>Documento (https)<input name="document_url" type="url"/></label></Form></details>}
    {['delivered', 'closed'].includes(r.state) && <Form org={org} action="services.feedback" label="Enviar evaluación"><input type="hidden" name="id" value={r.id}/><label>Satisfacción (1-5)<input name="satisfaction" type="number" min={1} max={5} required defaultValue={r.satisfaction ?? ''}/></label><label>Comentario<textarea name="satisfaction_note"/></label><label className={s.inline}><input type="checkbox" name="renewal" defaultChecked={r.renewal_requested}/> Solicitar renovación</label></Form>}
   </article>; }) : <Empty>Aún no hay solicitudes.</Empty>}</section>
  {manage && <ActionsPanel org={org} module="services" actions={data.actions} resourceOptions={(data.requests as any[]).map(r => ({id: r.id, label: findService(r.service_key)?.title ?? r.service_key}))}/>}
 </div>;
}

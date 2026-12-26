import {ARCHETYPES, INDUSTRIES} from './catalog.ts';
import {goodness} from './engine.ts';
import {INDICATORS, WORLD_VARS} from './types.ts';
import type {Condition, Delta, IndicatorKey, Option, Scenario, Text} from './types.ts';
import {COMPETENCIES} from '../competency-matrix.ts';

const ID = /^[a-zA-Z0-9_-]{1,80}$/;

/** Costos (efectos que empeoran un indicador) de una opción, sumando inmediatos y diferidos. */
export function optionCosts(o: Option): IndicatorKey[] {
  const all: Delta[] = [o.effects, ...(o.deferred ?? []).map(d => d.effects)];
  return [...new Set(all.flatMap(d => (Object.entries(d) as [IndicatorKey, number][]).filter(([k, v]) => goodness(k, v) < 0).map(([k]) => k)))];
}
/** Balance con signo (beneficios − costos) de una opción, inmediato + diferido. */
export function optionBalance(o: Option): number {
  const all: Delta[] = [o.effects, ...(o.deferred ?? []).map(d => d.effects)];
  return all.reduce((acc, d) => acc + (Object.entries(d) as [IndicatorKey, number][]).reduce((a, [k, v]) => a + goodness(k, v) * Math.abs(v), 0), 0);
}

/** Devuelve la lista de problemas del escenario. Vacía = válido. */
export function scenarioErrors(s: Scenario, {requireEnglish = true} = {}): string[] {
  const errs: string[] = [];
  const err = (m: string) => errs.push(m);
  const txt = (t: Text | undefined, where: string) => {
    if (!t?.es?.trim()) err(`${where}: falta texto en español`);
    else if (requireEnglish && !t.en?.trim()) err(`${where}: falta texto en inglés`);
  };
  const nodes = new Map(s.nodes.map(n => [n.id, n]));
  const optionIds = new Set(s.nodes.flatMap(n => n.options.map(o => o.id)));
  const closeIds = new Set(s.closes.map(c => c.id));
  const delta = (d: Delta, where: string) => {
    for (const [k, v] of Object.entries(d)) if (!(INDICATORS as readonly string[]).includes(k) || !Number.isFinite(v)) err(`${where}: indicador inválido ${k}`);
  };
  const cond = (c: Condition | undefined, where: string) => {
    if (!c) return;
    if (c.min) delta(c.min, where); if (c.max) delta(c.max, where);
    for (const o of c.chose ?? []) if (!optionIds.has(o)) err(`${where}: opción desconocida ${o}`);
    for (const [k, v] of Object.entries(c.world ?? {})) {
      const def = s.world[k as keyof typeof s.world];
      if (!def || !def.some(x => x.id === v)) err(`${where}: valor de mundo inválido ${k}=${v}`);
    }
    for (const a of c.archetype ?? []) if (!ARCHETYPES[a]) err(`${where}: arquetipo inválido ${a}`);
    for (const k of c.industry ?? []) if (!INDUSTRIES.some(i => i.key === k)) err(`${where}: industria inválida ${k}`);
    (c.all ?? []).forEach((x, i) => cond(x, `${where}.all${i}`)); (c.any ?? []).forEach((x, i) => cond(x, `${where}.any${i}`));
  };

  if (!ID.test(s.id) || !Number.isSafeInteger(s.version) || s.version < 1) err('id o versión inválidos');
  txt(s.title, 'title'); txt(s.brief, 'brief');
  for (const k of INDICATORS) if (!(s.initial[k] >= 0 && s.initial[k] <= 100)) err(`initial.${k} fuera de 0–100`);
  for (const v of WORLD_VARS) {
    const def = s.world[v];
    if (!def?.length || def.some(x => !(x.weight > 0) || !ID.test(x.id))) err(`world.${v} inválido`);
    def?.forEach(x => txt(x.label, `world.${v}.${x.id}`));
  }
  delta(s.investigateCost, 'investigateCost');
  if (nodes.size !== s.nodes.length) err('ids de nodo repetidos');
  if (!nodes.has(s.start)) err('start no existe');
  if (closeIds.size !== s.closes.length) err('ids de cierre repetidos');
  if (s.closes.length < 6 || s.closes.length > 8) err(`se esperan 6–8 cierres, hay ${s.closes.length}`);
  for (const c of s.closes) { txt(c.title, `close.${c.id}`); txt(c.summary, `close.${c.id}.summary`); txt(c.epilogue3m, `close.${c.id}.3m`); txt(c.epilogue1y, `close.${c.id}.1y`); }

  const referenced = new Set<string>();
  for (const n of s.nodes) {
    const w = `node.${n.id}`;
    if (!ID.test(n.id)) err(`${w}: id inválido`);
    txt(n.title, w); txt(n.body, `${w}.body`);
    for (const t of Object.values(n.bodyByArchetype ?? {})) txt(t, `${w}.bodyByArchetype`);
    if (n.kind === 'final') {
      if (n.options.length) err(`${w}: un nodo final no tiene opciones`);
      if (!n.closes?.length) err(`${w}: nodo final sin cierres`);
      else if (n.closes[n.closes.length - 1].when) err(`${w}: la última regla de cierre debe ser incondicional`);
      for (const r of n.closes ?? []) { if (!closeIds.has(r.close)) err(`${w}: cierre desconocido ${r.close}`); referenced.add(r.close); cond(r.when, w); }
      continue;
    }
    if (!n.options.length) err(`${w}: sin opciones`);
    if (new Set(n.options.map(o => o.id)).size !== n.options.length) err(`${w}: opciones repetidas`);
    const inaction = n.options.filter(o => o.inaction);
    if (n.timeLimit && inaction.length !== 1) err(`${w}: un nodo con tiempo necesita exactamente una opción «no decidir»`);
    if (inaction.some(o => o.requires)) err(`${w}: «no decidir» no puede tener condiciones`);
    if (!n.options.some(o => !o.requires)) err(`${w}: al menos una opción debe estar siempre disponible`);
    for (const o of n.options) {
      const wo = `${w}.${o.id}`;
      txt(o.label, wo); if (o.feedback) txt(o.feedback, `${wo}.feedback`);
      if (!ID.test(o.id)) err(`${wo}: id inválido`);
      for (const t of [o.next, ...(o.nextWhen ?? []).map(r => r.next)]) if (!nodes.has(t)) err(`${wo}: destino desconocido ${t}`);
      (o.nextWhen ?? []).forEach(r => cond(r.when, wo));
      delta(o.effects, wo); cond(o.requires, wo);
      for (const v of o.variants ?? []) { delta(v.effects, wo); cond(v.when, wo); if (v.note) txt(v.note, `${wo}.note`); }
      for (const d of o.deferred ?? []) {
        delta(d.effects, wo); cond(d.when, wo); txt(d.text, `${wo}.deferred`);
        if (d.afterSteps === undefined && !d.atNode) err(`${wo}: efecto diferido sin disparador`);
        if (d.atNode && !nodes.has(d.atNode)) err(`${wo}: atNode desconocido ${d.atNode}`);
        if (d.afterSteps !== undefined && !(Number.isInteger(d.afterSteps) && d.afterSteps >= 1)) err(`${wo}: afterSteps inválido`);
      }
      if (!optionCosts(o).length) err(`${wo}: la opción no tiene ningún costo`);
      if (n.kind === 'dilemma' && optionBalance(o) >= 0) err(`${wo}: en un dilema ninguna opción puede salir ganando (balance ${optionBalance(o)})`);
      if (!o.competencies.length || o.competencies.some(c => !(c in COMPETENCIES))) err(`${wo}: competencias inválidas`);
    }
  }
  for (const c of closeIds) if (!referenced.has(c)) err(`cierre ${c} nunca se alcanza`);
  for (const ev of s.events ?? []) {
    txt(ev.title, `event.${ev.id}`); txt(ev.body, `event.${ev.id}.body`); delta(ev.effects, `event.${ev.id}`); cond(ev.when, `event.${ev.id}`);
    if (!(ev.probability > 0 && ev.probability <= 1)) err(`event.${ev.id}: probabilidad inválida`);
    for (const [k, v] of Object.entries(ev.setWorld ?? {})) if (!s.world[k as keyof typeof s.world]?.some(x => x.id === v)) err(`event.${ev.id}: setWorld inválido`);
  }

  // Grafo dirigido acíclico: varios caminos pueden converger en un mismo nodo, pero nunca en ciclo.
  const state = new Map<string, 1|2>();
  const visit = (id: string): void => {
    if (state.get(id) === 1) { err(`ciclo en ${id}`); return; }
    if (state.get(id) === 2 || !nodes.has(id)) return;
    state.set(id, 1);
    for (const o of nodes.get(id)!.options) for (const t of [o.next, ...(o.nextWhen ?? []).map(r => r.next)]) visit(t);
    state.set(id, 2);
  };
  if (nodes.has(s.start)) visit(s.start);
  for (const n of s.nodes) if (!state.has(n.id)) err(`nodo inalcanzable ${n.id}`);
  return errs;
}

export function assertValidScenario(s: Scenario, opts?: {requireEnglish?: boolean}): void {
  const e = scenarioErrors(s, opts);
  if (e.length) throw new Error(`Escenario ${s.id} inválido:\n- ${e.join('\n- ')}`);
}

/** Valida las situaciones de industria contra los escenarios (ids de opción únicos en todo el simulador). */
export function industryErrors(scenarios: readonly Scenario[]): string[] {
  const errs: string[] = [];
  const err = (m: string) => errs.push(m);
  const taken = new Set(scenarios.flatMap(s => s.nodes.flatMap(n => n.options.map(o => o.id))));
  const seen = new Set<string>();
  const txt = (t: Text | undefined, w: string) => { if (!t?.es?.trim() || !t.en?.trim()) err(`${w}: falta texto en español o inglés`); };
  for (const ind of INDUSTRIES) {
    if (ind.situations.length < 2) err(`${ind.key}: se esperan al menos 2 situaciones`);
    for (const sit of ind.situations) {
      const w = `${ind.key}.${sit.id}`;
      if (!ID.test(sit.id) || seen.has(sit.id)) err(`${w}: id inválido o repetido`); seen.add(sit.id);
      txt(sit.title, w); txt(sit.body, `${w}.body`);
      const inaction = sit.options.filter(o => o.inaction);
      if (sit.timeLimit && inaction.length !== 1) err(`${w}: con tiempo necesita exactamente una opción «no decidir»`);
      if (sit.options.filter(o => !o.inaction).length < 2) err(`${w}: se esperan al menos 2 opciones reales`);
      for (const o of sit.options) {
        const wo = `${w}.${o.id}`;
        if (!ID.test(o.id) || taken.has(o.id) || seen.has(o.id)) err(`${wo}: id inválido o repetido`); seen.add(o.id);
        txt(o.label, wo);
        for (const [k, v] of Object.entries(o.effects)) if (!(INDICATORS as readonly string[]).includes(k) || !Number.isFinite(v)) err(`${wo}: indicador inválido ${k}`);
        if (!optionCosts(o as Option).length) err(`${wo}: la opción no tiene ningún costo`);
        if (!o.competencies.length || o.competencies.some(c => !(c in COMPETENCIES))) err(`${wo}: competencias inválidas`);
        for (const d of o.deferred ?? []) { if (d.atNode || d.afterSteps === undefined) err(`${wo}: en situaciones el efecto diferido usa afterSteps`); txt(d.text, `${wo}.deferred`); }
      }
    }
  }
  return errs;
}

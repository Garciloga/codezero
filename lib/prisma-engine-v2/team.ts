/**
 * Resumen para líderes de las simulaciones que cada persona decidió compartir.
 * Puro: recibe filas ya autorizadas por la base de datos y reconstruye cada simulación con el
 * motor (nunca confía en cierres guardados). Al navegador solo llega este resumen, sin acciones.
 * Es práctica (clase `simulation`): no es evaluación de desempeño ni evidencia de competencia.
 */
import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';
import {DIFFICULTIES, INDUSTRIES} from './catalog.ts';
import {debrief} from './analysis.ts';
import {exportCarry, nodeOf, replayGame, situationOf, text} from './engine.ts';
import {scenarioById} from './registry.ts';
import type {Action} from './engine.ts';
import type {Carry, CloseOutcome, GameConfig, Locale} from './types.ts';

export type SharedRow = {id: string; owner_id: string; display_name?: string; scenario: string; version: number; config: GameConfig;
  carry_from: string | null; actions: Action[]; finished: boolean; close: string | null; updated_at: string};

export type MemberResult = {
  id: string; scenario: string; scenarioTitle: string; position: string; closeTitle: string; outcome: CloseOutcome;
  noReturn: string | null; competencies: {key: CompetencyKey; label: string; count: number}[];
  difficulty: string; industry: string; situation: string | null; timeouts: number; date: string;
};
export type TeamMember = {id: string; name: string; results: MemberResult[]};
export type TeamSummary = {
  members: TeamMember[];
  outcomes: Partial<Record<CloseOutcome, number>>;
  competencies: {key: CompetencyKey; label: string; count: number; people: number}[];
  total: number; skipped: number; evidenceClass: 'simulation';
};

export function summarizeTeam(rows: readonly SharedRow[], chain: readonly SharedRow[], locale: Locale = 'es'): TeamSummary {
  const all = new Map([...chain, ...rows].map(r => [r.id, r]));
  const carries = new Map<string, Carry | null>();
  const carryOf = (id: string | null, owner: string, depth = 0): Carry | undefined => {
    if (!id) return undefined;
    if (depth > 20) throw new Error('CHAIN_TOO_DEEP');
    if (carries.has(id)) return carries.get(id) ?? undefined;
    const r = all.get(id);
    const s = r && scenarioById(r.scenario);
    if (!r || !s || r.owner_id !== owner || !r.finished || s.version !== r.version) throw new Error('CHAIN_UNAVAILABLE');
    const c = exportCarry(s, replayGame(s, r.config, r.actions, carryOf(r.carry_from, owner, depth + 1)));
    carries.set(id, c);
    return c;
  };

  const members = new Map<string, TeamMember>();
  const outcomes: TeamSummary['outcomes'] = {};
  const comp = new Map<CompetencyKey, {count: number; people: Set<string>}>();
  let skipped = 0;
  for (const r of rows) {
    const s = scenarioById(r.scenario);
    try {
      if (!s || s.version !== r.version || !r.finished) throw new Error('SKIP');
      const carry = carryOf(r.carry_from, r.owner_id);
      const st = replayGame(s, r.config, r.actions, carry);
      if (!st.finished || !st.close) throw new Error('SKIP');
      const close = s.closes.find(c => c.id === st.close)!;
      const d = debrief(s, st, carry);
      const nr = d.noReturn;
      const noReturn = !nr ? null : nr.option
        ? `${text(nodeOf(s, nr.node).title, locale)} → ${text((nodeOf(s, nr.node).options.find(o => o.id === nr.option) ?? situationOf(st)?.options.find(o => o.id === nr.option))?.label, locale)}`
        : text(nodeOf(s, nr.node).title, locale);
      const m = members.get(r.owner_id) ?? {id: r.owner_id, name: (r.display_name ?? '').trim().slice(0, 100) || 'Integrante del equipo', results: []};
      m.results.push({id: r.id, scenario: s.id, scenarioTitle: text(s.title, locale), position: s.position, closeTitle: text(close.title, locale),
        outcome: close.outcome, noReturn, competencies: d.competencies,
        difficulty: text(DIFFICULTIES[st.config.difficulty].label, locale),
        industry: text(INDUSTRIES.find(i => i.key === st.config.industry)!.label, locale),
        situation: st.situation ? text(situationOf(st)!.title, locale) : null, timeouts: d.timeouts, date: r.updated_at});
      members.set(r.owner_id, m);
      outcomes[close.outcome] = (outcomes[close.outcome] ?? 0) + 1;
      for (const c of d.competencies) {
        const e = comp.get(c.key) ?? {count: 0, people: new Set<string>()};
        e.count += c.count; e.people.add(r.owner_id); comp.set(c.key, e);
      }
    } catch { skipped++; }
  }
  return {
    members: [...members.values()].sort((a, b) => a.name.localeCompare(b.name, 'es')),
    outcomes,
    competencies: [...comp].map(([key, v]) => ({key, label: COMPETENCIES[key], count: v.count, people: v.people.size}))
      .sort((a, b) => b.people - a.people || b.count - a.count || a.key.localeCompare(b.key)),
    total: rows.length - skipped, skipped, evidenceClass: 'simulation',
  };
}

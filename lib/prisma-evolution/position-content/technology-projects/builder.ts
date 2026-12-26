/**
 * Compiles F3 chapter specs into AuthoredChapter objects for the existing
 * narrative compiler (lib/prisma-evolution/narrative/compiler.ts) and the
 * Detroid engine. Nothing here changes the shared engine or contracts.
 *
 * Causal model (deterministic, data-driven):
 * - The "expedite" action plants the thread scheduled for that chapter: a flag,
 *   a future hook dated to the month of its next echo and a lesson.
 * - A later chapter that echoes the thread opens a recovery node ONLY when the
 *   flag (or its partial-containment `.watch` flag) is still in the world;
 *   otherwise a dividend node rewards the earlier decision.
 * - Repairs never rewrite history: they are new events whose carry clears the
 *   flag and resolves the hook. Partial containment swaps the flag for `.watch`.
 * - Every unresolved thread raises the starting risk of later chapters.
 */
import type {Metrics} from '../../../detroid/engine.ts';
import type {AuthoredChapter,AuthoredChoice,AuthoredNode,Condition,FutureHook} from '../../narrative/types.ts';
import type {ChapterSpec,PositionProfile,ThreadId} from './types.ts';

export const F3_CONTENT_VERSION = 1;
export const F3_FIRST_ORDER = 7;
export const F3_LAST_ORDER = 36;
export const F3_EXTENDED_CHAPTERS = F3_LAST_ORDER - F3_FIRST_ORDER + 1;
const T = (s: string) => ({'es-MX': s} as const);

/** order → [planted thread, echoed thread]. Shared rhythm; content differs per role. */
export const F3_SCHEDULE: Readonly<Record<number, readonly [ThreadId|null, ThreadId|null]>> = Object.freeze({
  7:['A','O'],8:['B','A'],9:['C',null],10:['D','B'],11:['E','C'],12:['F',null],
  13:['B','A'],14:['C','D'],15:['A','E'],16:['D','B'],17:['E','F'],18:['F','C'],
  19:['A',null],20:['B','D'],21:['C','A'],22:['F','E'],23:['D','F'],24:['E','B'],
  25:['A',null],26:['F','C'],27:['E','F'],28:['B','D'],29:['C','E'],30:['D','A'],
  31:['A','F'],32:['B','E'],33:['C','B'],34:['D','C'],35:['A','D'],36:[null,'A'],
});

export const levelOf = (order: number) => Math.ceil(order / 6);
export const monthOf = (order: number) => Math.floor((order - 1) / 3) + 1;

export function threadFlag(position: string, t: ThreadId) { return position + '.' + t; }
export function watchFlag(position: string, t: ThreadId) { return position + '.' + t + '.watch'; }
export function threadHook(position: string, t: ThreadId) { return position + '.' + t + '.hook'; }
/** Original PR #432 debts that the first extended chapter can surface. */
function originFlags(position: string) { return [position + '_debt_5', position + '_debt_6']; }
function flagsOf(position: string, t: ThreadId) { return t === 'O' ? originFlags(position) : [threadFlag(position,t), watchFlag(position,t)]; }

export type CausalPlan = Readonly<Record<number, readonly [ThreadId|null, ThreadId|null]>>;
/** Effective [planted, echoed] per order for a profile (spec overrides on top of F3_SCHEDULE). */
export function causalPlan(p: PositionProfile): CausalPlan {
  const out: Record<number, readonly [ThreadId|null, ThreadId|null]> = {};
  p.chapters.forEach((c, i) => { const o = F3_FIRST_ORDER + i, d = F3_SCHEDULE[o] ?? [null, null];
    out[o] = [c.pl === undefined ? d[0] : c.pl, c.ec === undefined ? d[1] : c.ec]; });
  return Object.freeze(out);
}
export function nextEcho(plan: CausalPlan, t: ThreadId, after: number): number|null {
  for (let o = after + 1; o <= F3_LAST_ORDER; o++) if (plan[o]?.[1] === t) return o;
  return null;
}

function hookFor(plan: CausalPlan, position: string, t: ThreadId, from: number, name: string): FutureHook[] {
  const at = nextEcho(plan, t, from);
  return at ? [{id: threadHook(position,t), month: monthOf(at), summary: T('Un compromiso pendiente sobre «' + name + '» volverá a requerir explicaciones.')}] : [];
}

function scale(delta: Metrics, k: number): Metrics {
  const out: Metrics = {};
  for (const [key, v] of Object.entries(delta)) out[key] = Math.round(v * k);
  return out;
}

export function buildChapter(position: string, p: PositionProfile, spec: ChapterSpec, order: number): AuthoredChapter {
  const plan = causalPlan(p);
  const [plant, echo] = plan[order] ?? fail('ORDER_OUT_OF_RANGE:' + order);
  const level = levelOf(order), month = monthOf(order), k = 1 + (level - 2) * 0.15;
  if (!!echo !== !!spec.e) fail('ECHO_TEXT_MISMATCH:' + position + ':' + order);
  if (level >= 4 && !spec.k) fail('CONFLICT_REQUIRED:' + position + ':' + order);
  if (level >= 5 && !spec.p) fail('PARALLEL_REQUIRED:' + position + ':' + order);
  if (level >= 6 && !spec.g) fail('STRATEGIES_REQUIRED:' + position + ':' + order);
  const name = (t: ThreadId) => t === 'O' ? 'compromisos de las primeras etapas' : p.threads[t].name;
  const echoAny: Condition|undefined = echo ? {any: flagsOf(position, echo).map(flag => ({flag}))} : undefined;
  const echoNone: Condition|undefined = echo ? {all: flagsOf(position, echo).map(notFlag => ({notFlag}))} : undefined;
  const entryRules = echo ? [{when: echoAny!, next: 'echo'}, {when: echoNone!, next: 'dividend'}] : undefined;
  const after = level >= 4 ? 'conflict' : 'close';
  const afterConflict = level >= 5 ? 'parallel' : 'close';
  const afterParallel = level >= 6 ? 'strategy' : 'close';
  const pd = p.domain;

  const plantCarry = plant
    ? {flags: [threadFlag(position, plant)], hooks: hookFor(plan, position, plant, order, name(plant)),
       lesson: T('Atajo en «' + name(plant) + '»: ahorra tiempo hoy y deja una obligación con fecha.')}
    : {flags: [position + '.year_end'], lesson: T('Declarar resuelta una deuda sin evidencia la traslada a la siguiente temporada.')};

  const brief: AuthoredNode = {id: 'brief', kind: 'decision', title: T(spec.t + '. ' + spec.s), unknowns: [...spec.u], choices: [
    {id: 'rigor', label: T(spec.a[0]), next: 'signal', nextWhen: entryRules, delta: scale(p.rigor, k), domains: [pd, 'ethics']},
    {id: 'expedite', label: T(spec.a[1]), next: 'signal', nextWhen: entryRules, delta: scale(p.expedite, k), carry: plantCarry, domains: [pd, 'finance']},
    {id: 'negotiate', label: T(spec.a[2]), next: 'signal', nextWhen: entryRules, delta: scale(p.negotiate, k), domains: [pd, 'leadership']},
  ]};
  const nodes: AuthoredNode[] = [brief];

  if (echo) {
    const flags = flagsOf(position, echo);
    const resolve = echo === 'O' ? [1,2,3,4].map(s => position + '_audit_' + s) : [threadHook(position, echo)];
    const watch = echo === 'O' ? position + '.O.watch' : watchFlag(position, echo);
    nodes.push({id: 'echo', kind: 'recovery', when: echoAny, title: T(spec.e!), unknowns: ['alcance real del daño acumulado'], choices: [
      {id: 'repair', label: T('Reparar la causa raíz de «' + name(echo) + '» y registrar un evento de corrección'), next: 'signal',
        delta: {capacity: -6 - level, risk: -9, evidence: 6, trust: 4, [p.metric]: 4}, carry: {clearFlags: flags, resolveHooks: resolve}, domains: ['ethics', pd]},
      {id: 'contain', label: T('Contener «' + name(echo) + '» con una mitigación temporal y fecha de revisión'), next: 'signal',
        delta: {capacity: -3, risk: -4, evidence: 3}, carry: {clearFlags: flags.filter(f => f !== watch), flags: [watch],
          resolveHooks: resolve, hooks: echo === 'O' ? [] : hookFor(plan, position, echo, order, name(echo))}, domains: ['operations', pd]},
      {id: 'defer', label: T('Posponer «' + name(echo) + '» para proteger la prioridad actual'), next: 'signal',
        delta: {capacity: 2, risk: 6, trust: -4, [p.secondary]: -3}, domains: [pd, 'finance']},
    ]});
    nodes.push({id: 'dividend', kind: 'event', when: echoNone,
      title: T(echo === 'O' ? 'Las primeras etapas se cerraron sin compromisos abiertos: el equipo llega con margen.' : p.threads[echo].dividend), choices: [
      {id: 'reinvest', label: T('Reinvertir el margen en prevención y documentación'), next: 'signal', delta: {quality: 4, evidence: 3, capacity: -2}, domains: [pd, 'operations']},
      {id: 'reserve', label: T('Reservar la capacidad para imprevistos del mes'), next: 'signal', delta: {capacity: 5, [p.secondary]: 2}, domains: [pd, 'finance']},
    ]});
  }

  const signal: AuthoredChoice[] = [
    {id: 'validate', label: T(p.signal[0]), next: after, delta: {evidence: 8, capacity: -5, risk: -3}, domains: ['ethics', pd]},
    {id: 'bound', label: T(p.signal[1]), next: after, delta: {capacity: 3, quality: 1, evidence: 2, [p.secondary]: -1}, domains: ['operations', pd]},
  ];
  if (level >= 3) signal.push({id: 'trace', label: T(p.signal[2]), next: after, minimumMetrics: {evidence: 14},
    delta: {evidence: 10, capacity: -7, risk: -5, [p.metric]: 3}, domains: [pd, 'operations']});
  nodes.push({id: 'signal', kind: 'decision', title: T(spec.c), unknowns: level >= 3 ? ['qué dependencia oculta conecta este caso con decisiones anteriores'] : [], choices: signal});

  if (level >= 4) {
    const [hA, hB, right] = spec.k!;
    const good = {risk: -4, [p.metric]: 5, evidence: 3}, bad = {risk: 6, [p.metric]: -3, capacity: -4};
    nodes.push({id: 'conflict', kind: 'decision', title: T('Diagnósticos contradictorios: «' + hA + '» frente a «' + hB + '». Ninguno es concluyente con la evidencia actual.'),
      unknowns: ['cuál hipótesis explica todos los síntomas'], choices: [
      {id: 'hypothesis-a', label: T('Actuar sobre la primera hipótesis: ' + hA), next: afterConflict, delta: right === 0 ? good : bad,
        ...(right === 0 ? {} : {carry: {lesson: T('Se actuó sobre un diagnóstico que la evidencia posterior no sostuvo.')}}), domains: [pd]},
      {id: 'hypothesis-b', label: T('Actuar sobre la segunda hipótesis: ' + hB), next: afterConflict, delta: right === 1 ? good : bad,
        ...(right === 1 ? {} : {carry: {lesson: T('Se actuó sobre un diagnóstico que la evidencia posterior no sostuvo.')}}), domains: [pd]},
      {id: 'discriminate', label: T(p.discriminate), next: afterConflict, minimumMetrics: {capacity: 20},
        delta: {evidence: 9, capacity: -8, risk: -2, [p.metric]: 3}, domains: ['ethics', pd]},
    ]});
  }
  if (level >= 5) {
    nodes.push({id: 'parallel', kind: 'event', title: T('Incidente simultáneo: ' + spec.p + '. La capacidad no alcanza para atender ambos frentes al mismo nivel.'),
      unknowns: ['cuánto durará el segundo incidente'], choices: [
      {id: 'triage', label: T(p.parallel[0]), next: afterParallel, delta: {risk: -2, trust: -2, capacity: -3, [p.metric]: 2}, domains: [pd, 'leadership']},
      {id: 'split', label: T(p.parallel[1]), next: afterParallel, delta: {capacity: -6, trust: 2},
        later: [{at: 'close', delta: {risk: 3, quality: -2}}], domains: [pd, 'operations']},
      {id: 'borrow', label: T(p.parallel[2]), next: afterParallel, minimumMetrics: {capacity: 25}, delta: {capacity: -10, risk: -5, trust: 3, [p.secondary]: -2}, domains: ['leadership', 'finance']},
    ]});
  }
  if (level >= 6) {
    const [cons, bal, bold] = spec.g!;
    nodes.push({id: 'strategy', kind: 'decision', title: T('Para cerrar «' + spec.t + '» hay tres estrategias técnicamente defendibles con riesgos distintos.'),
      unknowns: ['cómo reaccionarán los stakeholders en el próximo trimestre'], choices: [
      {id: 'conservative', label: T(cons), next: 'close', delta: {capacity: -8, risk: -7, [p.metric]: 2, trust: 2}, domains: [pd, 'ethics']},
      {id: 'balanced', label: T(bal), next: 'close', delta: {capacity: -5, risk: -3, quality: 3, [p.metric]: 4}, domains: [pd, 'operations']},
      {id: 'bold', label: T(bold), next: 'close', minimumMetrics: {evidence: 20}, delta: {capacity: 2, risk: 6, [p.metric]: 7, [p.secondary]: -3},
        carry: {flags: [position + '.bold.' + order], lesson: T('Una apuesta ambiciosa queda abierta y deberá demostrar su resultado.')}, domains: ['commercial', pd]},
    ]});
  }
  nodes.push({id: 'close', kind: 'close', terminal: true, title: T('Cierre del capítulo: registra hipótesis, decisión, evidencia y compromisos pendientes.'), choices: []});

  const accumulated = (['A','B','C','D','E','F'] as const).map(t => ({
    when: {any: flagsOf(position, t).map(flag => ({flag}))} as Condition, delta: {risk: 3, capacity: -2, [p.secondary]: -2},
  }));
  return Object.freeze({
    key: 'position-' + position + '-x' + String(order).padStart(2, '0'), seasonId: 'position-' + position,
    order, contentVersion: F3_CONTENT_VERSION, status: 'draft' as const,
    title: T('Mes ' + month + ' · Nivel ' + level + ' · ' + spec.t),
    competencies: ['razonamiento causal', 'gestión de riesgo técnico', 'decisiones con información incompleta'],
    initial: {quality: 50, capacity: 72 - 4 * level, risk: 18 + 3 * level, trust: 50, evidence: 10, [p.metric]: 50, [p.secondary]: 50},
    initialWhen: accumulated, start: 'brief', nodes,
  });
}

function fail(message: string): never { throw new Error(message); }

/**
 * Simulaciones guardadas del simulador v2. Reglas:
 *  - El servidor sortea la semilla: nadie puede elegir ni repetir un mundo favorable.
 *  - Las acciones solo se agregan al final (append-only): una decisión tomada no se corrige.
 *  - Una sola simulación abierta por escenario y persona: hay que terminarla antes de empezar otra.
 *    Las simulaciones terminadas se conservan; repetir crea una simulación nueva.
 *  - Con temporizador, el servidor mide el tiempo: si la decisión llega tarde, se aplica «no decidir».
 *  - El estado nunca viene del cliente: se reconstruye con replayGame(semilla + acciones).
 * Lógica pura con repositorio inyectado; server.ts conecta Supabase.
 */
import {ARCHETYPES, DIFFICULTIES, INDUSTRIES} from './catalog.ts';
import {exportCarry, nodeOf, replayGame, timeLimitFor, act, type Action} from './engine.ts';
import {scenarioById} from './registry.ts';
import {WORLD_VARS} from './types.ts';
import type {ArchetypeKey, Carry, DifficultyKey, GameConfig, GameState, WorldVar} from './types.ts';

export const ATTEMPT_ID = /^[a-zA-Z0-9_-]{8,100}$/;
/** Margen por latencia de red antes de considerar vencido el tiempo. */
export const TIMER_GRACE_MS = 5000;
export const MAX_ACTIONS = 200;

export type AttemptRecord = {
  id: string; ownerId: string; scenario: string; version: number;
  config: GameConfig; timers: boolean; carryFrom: string | null;
  actions: Action[]; revision: number; nodeStartedAt: number;
  finished: boolean; close: string | null; createdAt: number;
};
export interface AttemptRepository {
  get(id: string): Promise<AttemptRecord | null>;
  listByOwner(ownerId: string): Promise<AttemptRecord[]>;
  insert(r: AttemptRecord): Promise<boolean>;
  /** Compare-and-swap por revisión. Devuelve false si otra escritura ganó. */
  update(r: AttemptRecord, expectedRevision: number): Promise<boolean>;
}
export class AttemptError extends Error {}
const fail = (code: string): never => { throw new AttemptError(code); };

export type StartInput = {scenario: string; archetype: ArchetypeKey; industry: string; difficulty: DifficultyKey; timers: boolean; fromAttempt: string | null};
export type ActInput = {id: string; revision: number; action: Action};

type Obj = Record<string, unknown>;
const obj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const exact = (v: Obj, keys: string[]) => Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const ID = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);

export function decodeAction(v: unknown): Action | null {
  if (!obj(v)) return null;
  if (v.type === 'choose' && exact(v, ['type', 'option']) && ID(v.option)) return {type: 'choose', option: v.option};
  if (v.type === 'timeout' && exact(v, ['type'])) return {type: 'timeout'};
  if (v.type === 'investigate' && exact(v, ['type', 'variable']) && (WORLD_VARS as readonly unknown[]).includes(v.variable)) return {type: 'investigate', variable: v.variable as WorldVar};
  return null;
}
export function decodeWrite(v: unknown): ({kind: 'start'} & StartInput) | ({kind: 'act'} & ActInput) | null {
  if (!obj(v)) return null;
  if (v.kind === 'start' && exact(v, ['kind', 'scenario', 'archetype', 'industry', 'difficulty', 'timers', 'fromAttempt'])
    && ID(v.scenario) && typeof v.archetype === 'string' && Object.hasOwn(ARCHETYPES, v.archetype)
    && typeof v.difficulty === 'string' && Object.hasOwn(DIFFICULTIES, v.difficulty)
    && INDUSTRIES.some(i => i.key === v.industry) && typeof v.timers === 'boolean'
    && (v.fromAttempt === null || (typeof v.fromAttempt === 'string' && ATTEMPT_ID.test(v.fromAttempt))))
    return v as {kind: 'start'} & StartInput;
  if (v.kind === 'act' && exact(v, ['kind', 'id', 'revision', 'action']) && typeof v.id === 'string' && ATTEMPT_ID.test(v.id)
    && Number.isSafeInteger(v.revision) && (v.revision as number) >= 1) {
    const action = decodeAction(v.action);
    return action ? {kind: 'act', id: v.id, revision: v.revision as number, action} : null;
  }
  return null;
}

/** Vista que se entrega al navegador: suficiente para reconstruir la simulación, sin poder alterarla. */
export type AttemptView = Pick<AttemptRecord, 'id'|'scenario'|'config'|'timers'|'actions'|'revision'|'finished'|'close'|'carryFrom'> & {secondsLeft: number | null; carry: Carry | null};

export function createAttemptService(repo: AttemptRepository, deps: {now: () => number; seed: () => number; newId: () => string}) {
  const scenarioOf = (r: AttemptRecord) => {
    const s = scenarioById(r.scenario);
    if (!s || s.version !== r.version) fail('SCENARIO_VERSION_UNAVAILABLE');
    return s!;
  };
  const carryOf = async (ownerId: string, id: string | null): Promise<Carry | undefined> => {
    if (!id) return undefined;
    const prev = await repo.get(id);
    if (!prev || prev.ownerId !== ownerId || !prev.finished) fail('CARRY_NOT_AVAILABLE');
    return exportCarry(scenarioOf(prev!), await stateOf(prev!));
  };
  const stateOf = async (r: AttemptRecord): Promise<GameState> => replayGame(scenarioOf(r), r.config, r.actions, await carryOf(r.ownerId, r.carryFrom));
  const secondsLeft = async (r: AttemptRecord, st?: GameState) => {
    if (!r.timers || r.finished) return null;
    const state = st ?? await stateOf(r);
    const limit = timeLimitFor(scenarioOf(r), state);
    return limit === null ? null : Math.max(0, Math.ceil((limit * 1000 - (deps.now() - r.nodeStartedAt)) / 1000));
  };
  const view = async (r: AttemptRecord, st?: GameState): Promise<AttemptView> => ({id: r.id, scenario: r.scenario, config: r.config, timers: r.timers,
    actions: r.actions, revision: r.revision, finished: r.finished, close: r.close, carryFrom: r.carryFrom, secondsLeft: await secondsLeft(r, st),
    carry: (await carryOf(r.ownerId, r.carryFrom)) ?? null});

  return {
    async list(ownerId: string) {
      const all = await repo.listByOwner(ownerId);
      return {open: await Promise.all(all.filter(r => !r.finished).map(r => view(r))),
        finished: all.filter(r => r.finished).sort((a, b) => b.createdAt - a.createdAt).slice(0, 20)
          .map(r => ({id: r.id, scenario: r.scenario, close: r.close, createdAt: r.createdAt}))};
    },
    async start(ownerId: string, input: StartInput): Promise<AttemptView> {
      const s = scenarioById(input.scenario) ?? fail('SCENARIO_NOT_FOUND');
      const mine = await repo.listByOwner(ownerId);
      if (mine.some(r => !r.finished && r.scenario === s.id)) fail('OPEN_ATTEMPT_EXISTS');
      if (input.fromAttempt) {
        const prev = mine.find(r => r.id === input.fromAttempt);
        if (!prev || !prev.finished || !scenarioById(prev.scenario)?.chainsTo?.includes(s.id)) fail('CARRY_NOT_AVAILABLE');
      }
      const config: GameConfig = {seed: deps.seed(), archetype: input.archetype, industry: input.industry, difficulty: input.difficulty};
      const r: AttemptRecord = {id: deps.newId(), ownerId, scenario: s.id, version: s.version, config, timers: input.timers,
        carryFrom: input.fromAttempt, actions: [], revision: 1, nodeStartedAt: deps.now(), finished: false, close: null, createdAt: deps.now()};
      await stateOf(r); // valida la cadena antes de guardar
      if (!(await repo.insert(r))) fail('REVISION_CONFLICT');
      return view(r);
    },
    async act(ownerId: string, input: ActInput): Promise<AttemptView & {applied: Action}> {
      const r = await repo.get(input.id);
      if (!r || r.ownerId !== ownerId) fail('ATTEMPT_NOT_FOUND');
      if (r!.finished) fail('ATTEMPT_FINISHED');
      if (r!.revision !== input.revision) fail('REVISION_CONFLICT');
      if (r!.actions.length >= MAX_ACTIONS) fail('TOO_MANY_ACTIONS');
      const s = scenarioOf(r!);
      const before = await stateOf(r!);
      let action = input.action;
      // El reloj lo lleva el servidor: una decisión tardía se convierte en «no decidir».
      const left = await secondsLeft(r!, before);
      if (left !== null && action.type !== 'timeout' && deps.now() - r!.nodeStartedAt > timeLimitFor(s, before)! * 1000 + TIMER_GRACE_MS) action = {type: 'timeout'};
      if (action.type === 'timeout' && !nodeOf(s, before.node).options.some(o => o.inaction)) fail('INVALID_TRANSITION');
      let after: GameState;
      try { after = act(s, before, action); } catch { return fail('INVALID_TRANSITION'); }
      const next: AttemptRecord = {...r!, actions: [...r!.actions, action], revision: r!.revision + 1,
        nodeStartedAt: after.node !== before.node ? deps.now() : r!.nodeStartedAt, finished: after.finished, close: after.close};
      if (!(await repo.update(next, r!.revision))) fail('REVISION_CONFLICT');
      return {...(await view(next, after)), applied: action};
    },
  };
}

export function attemptFailureStatus(code: string): {status: number; error: string} {
  if (code === 'ATTEMPT_NOT_FOUND' || code === 'SCENARIO_NOT_FOUND') return {status: 404, error: code};
  if (['REVISION_CONFLICT', 'OPEN_ATTEMPT_EXISTS', 'ATTEMPT_FINISHED'].includes(code)) return {status: 409, error: code};
  if (['INVALID_TRANSITION', 'TOO_MANY_ACTIONS', 'CARRY_NOT_AVAILABLE', 'SCENARIO_VERSION_UNAVAILABLE'].includes(code)) return {status: 400, error: code};
  return {status: 500, error: 'PRISMA_V2_UNAVAILABLE'};
}

/** Repositorio en memoria (pruebas y desarrollo local). */
export function memoryAttemptRepository(): AttemptRepository {
  const rows = new Map<string, AttemptRecord>();
  const copy = (r: AttemptRecord) => structuredClone(r);
  return {
    async get(id) { const r = rows.get(id); return r ? copy(r) : null; },
    async listByOwner(o) { return [...rows.values()].filter(r => r.ownerId === o).map(copy); },
    async insert(r) { if (rows.has(r.id)) return false; rows.set(r.id, copy(r)); return true; },
    async update(r, expected) {
      const cur = rows.get(r.id);
      if (!cur || cur.revision !== expected || cur.finished) return false;
      if (r.actions.length !== cur.actions.length + 1 || JSON.stringify(r.actions.slice(0, -1)) !== JSON.stringify(cur.actions)) return false;
      rows.set(r.id, copy(r)); return true;
    },
  };
}

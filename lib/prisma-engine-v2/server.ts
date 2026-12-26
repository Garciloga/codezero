import 'server-only';
import {randomBytes, randomInt} from 'node:crypto';
import {createAdminSupabase} from '../admin';
import {getServerUser} from '../supabase-server';
import {createAttemptService, type AttemptRecord, type AttemptRepository} from './attempts.ts';

/** Apagado hasta aplicar la migración 20261116200000_prisma_v2_attempts.sql. */
export function prismaV2SavingEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_PRISMA_V2_SAVE === '1';
}

type Row = {id: string; owner_id: string; scenario: string; version: number; config: AttemptRecord['config']; timers: boolean;
  carry_from: string | null; actions: AttemptRecord['actions']; revision: number; node_started_at: string; finished: boolean; close: string | null; created_at: string};
const fromRow = (r: Row): AttemptRecord => ({id: r.id, ownerId: r.owner_id, scenario: r.scenario, version: r.version, config: r.config, timers: r.timers,
  carryFrom: r.carry_from, actions: r.actions, revision: Number(r.revision), nodeStartedAt: Date.parse(r.node_started_at), finished: r.finished,
  close: r.close, createdAt: Date.parse(r.created_at)});

function supabaseAttemptRepository(actor: string): AttemptRepository {
  const db = createAdminSupabase();
  const call = async (args: Record<string, unknown>) => {
    const {data, error} = await db.rpc('prisma_v2_attempt_store', {p_actor: actor, ...args});
    if (error) throw new Error('PRISMA_V2_UNAVAILABLE');
    return data as {rows?: Row[]; row?: Row | null; applied?: boolean};
  };
  const payload = (r: AttemptRecord) => ({id: r.id, scenario: r.scenario, version: r.version, config: r.config, timers: r.timers,
    carry_from: r.carryFrom ?? '', actions: r.actions, node_started_at: new Date(r.nodeStartedAt).toISOString(), finished: r.finished, close: r.close});
  return {
    async get(id) { const d = await call({p_action: 'read', p_id: id}); return d.row ? fromRow(d.row) : null; },
    async listByOwner() { return ((await call({p_action: 'list'})).rows ?? []).map(fromRow); },
    async insert(r) { return !!(await call({p_action: 'insert', p_id: r.id, p_attempt: payload(r)})).applied; },
    async update(r, expected) { return !!(await call({p_action: 'append', p_id: r.id, p_expected: expected, p_attempt: payload(r)})).applied; },
  };
}

/** Sesión: solo personas con sesión iniciada guardan; sin sesión se juega sin guardar. */
export async function prismaV2Session() {
  if (!prismaV2SavingEnabled()) return null;
  const {data: {user}} = await getServerUser();
  if (!user) return null;
  return {actorId: user.id, service: createAttemptService(supabaseAttemptRepository(user.id), {
    now: () => Date.now(), seed: () => randomInt(0, 2 ** 31 - 1), newId: () => randomBytes(12).toString('base64url')})};
}

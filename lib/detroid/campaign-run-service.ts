import type {Command} from './engine.ts';
import {assertValidCampaign, campaignView, causalHistory, decideCampaign, replayCampaign, stateDigest, type CampaignDefinition} from './causal-campaign.ts';

/** Persistent campaign run, independent of any single chapter attempt.
 * Only commands are authoritative; `stateDigest` is a derived integrity check. */
export type CampaignRun = {
  id: string; organizationId: string; ownerId: string;
  campaignId: string; campaignVersion: number;
  revision: number; commands: Command[]; stateDigest: string;
};
export type RunActor = {id: string; organizationId: string; active: boolean};
export interface CampaignRunRepository {
  /** Tenant-scoped read: MUST filter by organization, never by id alone. */
  read(organizationId: string, id: string): Promise<CampaignRun | null>;
  /** Atomic insert-if-absent. */
  insert(run: CampaignRun): Promise<boolean>;
  /** Atomic UPDATE WHERE organization AND revision=expected. */
  compareAndSwap(organizationId: string, id: string, expected: number, next: CampaignRun): Promise<boolean>;
}
export type RunDependencies = {
  repository: CampaignRunRepository;
  /** Trusted immutable registry; never resolved from request JSON. */
  campaign(id: string, version: number): Promise<CampaignDefinition | null>;
};

const ID = /^[a-zA-Z0-9_-]{1,100}$/;
/** Whitelist the only client-controlled fields. Anything else (metrics, flags, ledger, state) is dropped. */
export function sanitizeCommand(input: unknown): Command {
  const c = (input ?? {}) as Record<string, unknown>;
  return {requestId: c.requestId as string, node: c.node as string, choice: c.choice as string, reason: c.reason as string,
    confidence: c.confidence as number, assistance: c.assistance as Command['assistance']};
}

export function campaignRunService(deps: RunDependencies, opts: {maxRetries?: number} = {}) {
  const guard = (actor: RunActor) => { if (!actor?.active || !ID.test(actor.id ?? '') || !ID.test(actor.organizationId ?? '')) throw Error('FORBIDDEN'); };
  async function definition(id: string, version: number) {
    const def = await deps.campaign(id, version);
    if (!def || def.id !== id || def.version !== version) throw Error('CAMPAIGN_UNAVAILABLE');
    try { assertValidCampaign(def); } catch { throw Error('CAMPAIGN_UNAVAILABLE'); }
    return def;
  }
  async function load(actor: RunActor, id: string) {
    guard(actor);
    const run = await deps.repository.read(actor.organizationId, id);
    // Cross-tenant or foreign-owner rows are indistinguishable from missing ones.
    if (!run || run.organizationId !== actor.organizationId || run.ownerId !== actor.id) throw Error('NOT_FOUND');
    const def = await definition(run.campaignId, run.campaignVersion);
    return {run, def};
  }
  /** Recovery: rebuild from commands; a drifted/tampered digest is reported, never trusted. */
  function verify(def: CampaignDefinition, run: CampaignRun) {
    const state = replayCampaign(def, run.commands, {validated: true});
    const digest = stateDigest(state);
    return {state, digest, intact: digest === run.stateDigest};
  }
  return {
    async start(actor: RunActor, input: {id: string; campaignId: string; campaignVersion: number}) {
      guard(actor); if (!ID.test(input?.id ?? '')) throw Error('INVALID_ID');
      const def = await definition(input.campaignId, input.campaignVersion);
      const run: CampaignRun = {id: input.id, organizationId: actor.organizationId, ownerId: actor.id, campaignId: def.id, campaignVersion: def.version,
        revision: 0, commands: [], stateDigest: stateDigest(replayCampaign(def, [], {validated: true}))};
      if (!await deps.repository.insert(run)) {
        const existing = await deps.repository.read(actor.organizationId, input.id);
        // Idempotent start for the same owner/campaign; anything else conflicts.
        if (!existing || existing.ownerId !== actor.id || existing.campaignId !== def.id || existing.campaignVersion !== def.version) throw Error('RUN_CONFLICT');
        return campaignView(def, existing.commands);
      }
      return campaignView(def, []);
    },
    async view(actor: RunActor, id: string) { const {run, def} = await load(actor, id); return {id, revision: run.revision, ...campaignView(def, run.commands)}; },
    async decide(actor: RunActor, id: string, raw: unknown) {
      const command = sanitizeCommand(raw);
      for (let i = 0; i <= (opts.maxRetries ?? 3); i++) {
        const {run, def} = await load(actor, id);
        const next = decideCampaign(def, run.commands, command, {validated: true});
        if (next.decisions.length === run.commands.length) return {id, revision: run.revision, replayed: true, ...campaignView(def, run.commands)};
        const commands = [...run.commands, command];
        const saved: CampaignRun = {...run, revision: run.revision + 1, commands, stateDigest: stateDigest(next)};
        if (await deps.repository.compareAndSwap(actor.organizationId, id, run.revision, saved)) return {id, revision: saved.revision, replayed: false, ...campaignView(def, commands)};
        // Lost the race: reload and re-validate. The same requestId becomes idempotent, a different one becomes STALE_DECISION.
      }
      throw Error('REVISION_CONFLICT');
    },
    async history(actor: RunActor, id: string) { const {run, def} = await load(actor, id); return causalHistory(def, run.commands); },
    async recover(actor: RunActor, id: string) {
      const {run, def} = await load(actor, id); const v = verify(def, run);
      if (v.intact) return {repaired: false, revision: run.revision};
      const saved = {...run, revision: run.revision + 1, stateDigest: v.digest};
      if (!await deps.repository.compareAndSwap(actor.organizationId, id, run.revision, saved)) throw Error('REVISION_CONFLICT');
      return {repaired: true, revision: saved.revision};
    },
  };
}

/** Reference repository with real CAS semantics, used by tests and local QA only. */
export function memoryCampaignRunRepository(delay: () => Promise<void> = async () => {}): CampaignRunRepository & {rows: Map<string, CampaignRun>} {
  const rows = new Map<string, CampaignRun>(), key = (o: string, id: string) => `${o}/${id}`;
  return {rows,
    async read(o, id) { await delay(); const r = rows.get(key(o, id)); return r ? structuredClone(r) : null; },
    async insert(run) { await delay(); const k = key(run.organizationId, run.id); if (rows.has(k)) return false; rows.set(k, structuredClone(run)); return true; },
    async compareAndSwap(o, id, expected, next) {
      await delay(); const cur = rows.get(key(o, id));
      if (!cur || cur.revision !== expected || next.revision !== expected + 1 || next.organizationId !== o || next.ownerId !== cur.ownerId) return false;
      if (next.commands.length < cur.commands.length || cur.commands.some((c, i) => JSON.stringify(c) !== JSON.stringify(next.commands[i]))) return false;
      rows.set(key(o, id), structuredClone(next)); return true;
    }};
}

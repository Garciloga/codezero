import type {Command} from './engine.ts';
import {assertValidCampaign, campaignView, causalHistory, decideCampaign, replayCampaign, stateDigest, type CampaignDefinition} from './causal-campaign.ts';

/** Persistent campaign run, independent of any single chapter attempt.
 * Only commands are authoritative; `stateDigest` is a derived integrity check. */
export type CampaignRun = {
  id: string; organizationId: string; ownerId: string;
  campaignId: string; campaignVersion: number;
  revision: number; commands: Command[]; stateDigest: string;
  /** Derived by replay; the ONLY part of a run peers can see. */
  progress: RunProgress;
};
export type RunProgress = {chapter: string; month: number; decisions: number; finished: boolean};
export type MemberRole = 'owner' | 'admin' | 'manager' | 'supervisor' | 'learner';
export type Membership = {userId: string; role: MemberRole; reportsTo: string | null; active: boolean; displayName?: string};
export type ProgressRow = {ownerId: string; displayName: string; runId: string; campaignId: string; campaignVersion: number; progress: RunProgress; updatedAt: string};
export type RunActor = {id: string; organizationId: string; active: boolean};
export interface CampaignRunRepository {
  /** Tenant-scoped read: MUST filter by organization, never by id alone. */
  read(organizationId: string, id: string): Promise<CampaignRun | null>;
  /** Atomic insert-if-absent. */
  insert(run: CampaignRun): Promise<boolean>;
  /** Atomic UPDATE WHERE organization AND revision=expected. */
  compareAndSwap(organizationId: string, id: string, expected: number, next: CampaignRun): Promise<boolean>;
  /** Any active member: progress summaries only (no commands, digest or metrics). */
  listProgress(organizationId: string): Promise<ProgressRow[]>;
  /** Owner/admin: any run. Manager/supervisor: reporting chain only. Others: FORBIDDEN. Enforced by the store. */
  readForOversight(organizationId: string, ownerId: string, id: string): Promise<CampaignRun | null>;
}

/** Pure mirror of the SQL oversight rule, so policy is testable and identical in both layers. */
export function mayOversee(members: Membership[], actorId: string, targetId: string): boolean {
  const byId = new Map(members.filter(m => m.active).map(m => [m.userId, m]));
  const actor = byId.get(actorId); if (!actor || !byId.has(targetId)) return false;
  if (actor.role === 'owner' || actor.role === 'admin') return true;
  if (actor.role !== 'manager' && actor.role !== 'supervisor') return false;
  const seen = new Set<string>(); let cur = byId.get(targetId);
  while (cur?.reportsTo && !seen.has(cur.userId)) { seen.add(cur.userId); if (cur.reportsTo === actorId) return true; cur = byId.get(cur.reportsTo); }
  return false;
}
export function progressOf(state: {chapter: string; month: number; decisions: unknown[]; finished: boolean}): RunProgress {
  return {chapter: state.chapter, month: state.month, decisions: state.decisions.length, finished: state.finished};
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
        revision: 0, commands: [], stateDigest: '', progress: {chapter: '', month: 0, decisions: 0, finished: false}};
      const initial = replayCampaign(def, [], {validated: true}); run.stateDigest = stateDigest(initial); run.progress = progressOf(initial);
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
        const saved: CampaignRun = {...run, revision: run.revision + 1, commands, stateDigest: stateDigest(next), progress: progressOf(next)};
        if (await deps.repository.compareAndSwap(actor.organizationId, id, run.revision, saved)) return {id, revision: saved.revision, replayed: false, ...campaignView(def, commands)};
        // Lost the race: reload and re-validate. The same requestId becomes idempotent, a different one becomes STALE_DECISION.
      }
      throw Error('REVISION_CONFLICT');
    },
    async history(actor: RunActor, id: string) { const {run, def} = await load(actor, id); return causalHistory(def, run.commands); },
    async recover(actor: RunActor, id: string) {
      const {run, def} = await load(actor, id); const v = verify(def, run);
      if (v.intact) return {repaired: false, revision: run.revision};
      const saved = {...run, revision: run.revision + 1, stateDigest: v.digest, progress: progressOf(v.state)};
      if (!await deps.repository.compareAndSwap(actor.organizationId, id, run.revision, saved)) throw Error('REVISION_CONFLICT');
      return {repaired: true, revision: saved.revision};
    },
    /** Dashboard for every member: own + peers' progress, never campaign content. */
    async progressBoard(actor: RunActor, opts: {leader?: boolean} = {}) {
      guard(actor);
      const rows = await deps.repository.listProgress(actor.organizationId);
      return rows.map(r => ({ownerId: r.ownerId, displayName: r.displayName, own: r.ownerId === actor.id, runId: r.ownerId === actor.id || opts.leader ? r.runId : null,
        campaignId: r.campaignId, chapter: r.progress.chapter, month: r.progress.month, decisions: r.progress.decisions, finished: r.progress.finished, updatedAt: r.updatedAt}));
    },
    /** Read-only inspection for team leaders/admins. Never allows deciding on someone else's run. */
    async inspect(actor: RunActor, ownerId: string, id: string) {
      guard(actor); if (!ID.test(ownerId ?? '') || !ID.test(id ?? '')) throw Error('INVALID_ID');
      const run = await deps.repository.readForOversight(actor.organizationId, ownerId, id);
      if (!run || run.organizationId !== actor.organizationId || run.ownerId !== ownerId) throw Error('NOT_FOUND');
      const def = await definition(run.campaignId, run.campaignVersion);
      return {id, ownerId, readOnly: true as const, revision: run.revision, ...campaignView(def, run.commands), history: causalHistory(def, run.commands).entries};
    },
  };
}

/** Reference repository with real CAS semantics, used by tests and local QA only. */
export function memoryCampaignRunRepository(delay: () => Promise<void> = async () => {}, actorId?: string, members: Record<string, Membership[]> = {}): CampaignRunRepository & {rows: Map<string, CampaignRun>} {
  const rows = new Map<string, CampaignRun>(), key = (o: string, id: string) => `${o}/${id}`;
  return {rows,
    async listProgress(o) {
      await delay(); const ms = (members[o] ?? []).filter(m => m.active);
      if (!actorId || !ms.some(m => m.userId === actorId)) throw Error('FORBIDDEN');
      return [...rows.values()].filter(r => r.organizationId === o && ms.some(m => m.userId === r.ownerId))
        .map(r => ({ownerId: r.ownerId, displayName: ms.find(m => m.userId === r.ownerId)!.displayName ?? r.ownerId, runId: r.id, campaignId: r.campaignId, campaignVersion: r.campaignVersion, progress: {...r.progress}, updatedAt: '2026-10-30T00:00:00Z'}));
    },
    async readForOversight(o, owner, id) {
      await delay(); if (!actorId || !mayOversee(members[o] ?? [], actorId, owner)) throw Error('FORBIDDEN');
      const r = rows.get(key(o, id)); return r && r.ownerId === owner ? structuredClone(r) : null;
    },
    async read(o, id) { await delay(); const r = rows.get(key(o, id)); return r ? structuredClone(r) : null; },
    async insert(run) { await delay(); const k = key(run.organizationId, run.id); if (rows.has(k)) return false; rows.set(k, structuredClone(run)); return true; },
    async compareAndSwap(o, id, expected, next) {
      await delay(); const cur = rows.get(key(o, id));
      if (!cur || cur.revision !== expected || next.revision !== expected + 1 || next.organizationId !== o || next.ownerId !== cur.ownerId) return false;
      if (next.commands.length < cur.commands.length || cur.commands.some((c, i) => JSON.stringify(c) !== JSON.stringify(next.commands[i]))) return false;
      rows.set(key(o, id), structuredClone(next)); return true;
    }};
}

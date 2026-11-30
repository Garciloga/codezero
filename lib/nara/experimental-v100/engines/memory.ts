import {
  EpisodicMemoryRecord,
  SemanticFactRecord,
  VerifiedSessionContext,
  WorkingMemorySlot,
} from '../nara-types';

export class MemoryEngine {
  private episodic: EpisodicMemoryRecord[] = [];
  private semantic: SemanticFactRecord[] = [];
  private working: Map<string, WorkingMemorySlot> = new Map();

  constructor(seed?: { episodic?: EpisodicMemoryRecord[]; semantic?: SemanticFactRecord[] }) {
    if (seed?.episodic) this.episodic = [...seed.episodic];
    if (seed?.semantic) this.semantic = [...seed.semantic];
  }

  /** V75 — Episodic Memory with timestamps, provenance, TTL expiration & org/user isolation */
  recordEpisode(
    session: VerifiedSessionContext,
    input: {
      summary: string;
      provenance: string;
      language: 'es' | 'en' | 'bilingual';
      tags: string[];
      salience: number;
      ttlHours?: number;
    }
  ): EpisodicMemoryRecord {
    const now = new Date();
    const ttlMs = (input.ttlHours ?? 24 * 30) * 3600 * 1000;
    const record: EpisodicMemoryRecord = {
      id: `ep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      orgId: session.orgId,
      userId: session.userId,
      timestamp: now.toISOString(),
      expiresAt: new Date(now.getTime() + ttlMs).toISOString(),
      provenance: input.provenance,
      summary: input.summary,
      language: input.language,
      tags: Array.from(new Set(input.tags)),
      salience: Math.max(0, Math.min(1, input.salience)),
      consolidated: false,
    };
    this.episodic.push(record);
    return record;
  }

  retrieveEpisodes(
    session: VerifiedSessionContext,
    queryTokens: string[],
    nowMs = Date.now(),
    limit = 5
  ): EpisodicMemoryRecord[] {
    const tokenSet = new Set(queryTokens.map((t) => t.toLowerCase()));
    return this.episodic
      .filter((ep) => {
        if (ep.orgId !== session.orgId) return false;
        // Auditors/owners can inspect org episodes; operators only see their own userId unless shared org provenance
        if (session.role === 'operator' && ep.userId !== session.userId) return false;
        return new Date(ep.expiresAt).getTime() > nowMs;
      })
      .map((ep) => {
        const words = ep.summary.toLowerCase().split(/[^a-z0-9_]+/);
        const overlap = words.filter((w) => tokenSet.has(w)).length + ep.tags.filter((t) => tokenSet.has(t.toLowerCase())).length * 1.5;
        return { ep, score: overlap + ep.salience * 0.5 };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((entry) => entry.ep);
  }

  /** V76 — Semantic Memory with strict organization isolation */
  upsertFact(
    session: VerifiedSessionContext,
    fact: {
      subject: string;
      predicate: string;
      object: string;
      verified: boolean;
      confidence: number;
      source: string;
    }
  ): SemanticFactRecord {
    const existing = this.semantic.find(
      (f) =>
        f.orgId === session.orgId &&
        f.subject.toLowerCase() === fact.subject.toLowerCase() &&
        f.predicate.toLowerCase() === fact.predicate.toLowerCase()
    );
    const now = new Date().toISOString();
    if (existing) {
      existing.object = fact.object;
      existing.verified = fact.verified;
      existing.confidence = fact.confidence;
      existing.source = fact.source;
      existing.updatedAt = now;
      return existing;
    }
    const created: SemanticFactRecord = {
      id: `sf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      orgId: session.orgId,
      subject: fact.subject,
      predicate: fact.predicate,
      object: fact.object,
      verified: fact.verified,
      confidence: Math.max(0, Math.min(1, fact.confidence)),
      source: fact.source,
      updatedAt: now,
    };
    this.semantic.push(created);
    return created;
  }

  queryFacts(session: VerifiedSessionContext, queryTokens: string[], limit = 6): SemanticFactRecord[] {
    const tokenSet = new Set(queryTokens.map((t) => t.toLowerCase()));
    return this.semantic
      .filter((f) => f.orgId === session.orgId)
      .map((f) => {
        const text = `${f.subject} ${f.predicate} ${f.object}`.toLowerCase();
        let hits = 0;
        for (const t of tokenSet) {
          if (t.length > 2 && text.includes(t)) hits++;
        }
        return { f, score: hits + (f.verified ? 0.4 : 0) };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((entry) => entry.f);
  }

  /** V77 — Working Memory temporary cognitive scratchpad */
  setWorkingSlot(
    session: VerifiedSessionContext,
    taskId: string,
    update: Partial<Omit<WorkingMemorySlot, 'taskId' | 'orgId' | 'updatedAt'>>
  ): WorkingMemorySlot {
    const key = `${session.orgId}:${taskId}`;
    const existing = this.working.get(key) ?? {
      taskId,
      orgId: session.orgId,
      goal: '',
      premises: [],
      intermediateResults: [],
      activeHypotheses: [],
      updatedAt: new Date().toISOString(),
    };
    const next: WorkingMemorySlot = {
      ...existing,
      ...update,
      taskId,
      orgId: session.orgId,
      updatedAt: new Date().toISOString(),
    };
    this.working.set(key, next);
    return next;
  }

  getWorkingSlots(session: VerifiedSessionContext): WorkingMemorySlot[] {
    return Array.from(this.working.values()).filter((slot) => slot.orgId === session.orgId);
  }

  /** V95 — Supervised Memory Consolidation: deduplicate, purge expired, promote repeated episodes */
  consolidate(session: VerifiedSessionContext, nowMs = Date.now()): {
    expiredPurged: number;
    duplicatesRemoved: number;
    consolidatedEpisodes: number;
  } {
    let expiredPurged = 0;
    let duplicatesRemoved = 0;
    let consolidatedEpisodes = 0;

    const seenSummaries = new Set<string>();
    const kept: EpisodicMemoryRecord[] = [];

    for (const ep of this.episodic) {
      if (ep.orgId !== session.orgId) {
        kept.push(ep);
        continue;
      }
      if (new Date(ep.expiresAt).getTime() <= nowMs) {
        expiredPurged++;
        continue;
      }
      const norm = ep.summary.toLowerCase().trim();
      if (seenSummaries.has(norm)) {
        duplicatesRemoved++;
        continue;
      }
      seenSummaries.add(norm);
      if (!ep.consolidated && ep.salience >= 0.65) {
        ep.consolidated = true;
        consolidatedEpisodes++;
      }
      kept.push(ep);
    }

    this.episodic = kept;
    return { expiredPurged, duplicatesRemoved, consolidatedEpisodes };
  }

  snapshotForOrg(session: VerifiedSessionContext) {
    const now = Date.now();
    return {
      episodic: this.episodic.filter(
        (e) => e.orgId === session.orgId && new Date(e.expiresAt).getTime() > now
      ),
      semantic: this.semantic.filter((f) => f.orgId === session.orgId),
      working: this.getWorkingSlots(session),
    };
  }
}

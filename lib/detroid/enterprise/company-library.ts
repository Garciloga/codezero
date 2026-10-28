import {createHash} from 'node:crypto';
import {requireLaboratoryPermission} from './access.ts';
import {configureSyntheticCompany} from './synthetic-company.ts';
import type {LaboratoryAccessSource, LaboratoryPermission, SimulatedCompany, SimulatedCompanyInput} from './contracts.ts';

/**
 * Versioned library of fictional companies an organization reuses across scenarios.
 * Free text can still carry real data the automatic pattern misses, so a version is usable
 * only after a DIFFERENT person approves it with an explicit privacy review. Published and
 * archived versions are immutable; edits fork a new version. Same lifecycle as the scenario
 * editorial cycle (versioning.ts), without the template/graph parts.
 */
export type CompanyState = 'draft' | 'in_review' | 'published' | 'archived';
export type CompanyAction = 'save' | 'submit_review' | 'review' | 'publish' | 'archive' | 'fork';
export type CompanyVersion = {
  version: number; state: CompanyState; company: SimulatedCompany; contentHash: string;
  createdBy: string; lastEditedBy: string;
  review: {reviewerId: string; decision: 'approve' | 'request_changes'; privacyReviewed: boolean; at: string} | null;
  publishedAt: string | null;
};
export type CompanyReceipt = {organizationId: string; companyId: string; version: number; state: CompanyState; revision: number; contentHash: string};
export type CompanyAggregate = {
  organizationId: string; companyId: string; revision: number; versions: CompanyVersion[];
  audit: {sequence: number; action: CompanyAction; actorId: string; requestId: string; version: number;
    from: CompanyState | null; to: CompanyState; at: string; contentHash: string}[];
  requests: Record<string, {actorId: string; fingerprint: string; receipt: CompanyReceipt}>;
};
export type CompanyScope = {organizationId: string; companyId: string};
export interface CompanyLibraryRepository {
  /** One SERIALIZABLE transaction per (organizationId, companyId); re-authorize under the lock. */
  transaction<T>(scope: CompanyScope, work: (current: CompanyAggregate | null) => Promise<{next: CompanyAggregate; receipt: T}>): Promise<T>;
  read(scope: CompanyScope): Promise<CompanyAggregate | null>;
}
/** What a scenario may cite: an exact, published, human-approved snapshot. */
export type CompanyReference = {companyId: string; version: number; contentHash: string};

const ID = /^[A-Za-z0-9_-]{1,100}$/;
function fail(code: string): never { throw new Error(code); }
function validId(v: unknown): v is string { return typeof v === 'string' && ID.test(v) && !['__proto__', 'constructor', 'prototype'].includes(v); }
function canonical(v: unknown): string {
  if (v === null || typeof v === 'string' || typeof v === 'boolean' || typeof v === 'number') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (typeof v === 'object') return '{' + Object.keys(v as object).sort().map(k => JSON.stringify(k) + ':' + canonical((v as Record<string, unknown>)[k])).join(',') + '}';
  fail('INVALID_COMPANY_CONTENT');
}
export function companyHash(company: SimulatedCompany): string { return createHash('sha256').update(canonical(company)).digest('hex'); }
function permissionFor(action: CompanyAction): LaboratoryPermission {
  return action === 'review' ? 'review' : action === 'publish' || action === 'archive' ? 'publish' : 'edit';
}
function integrity(current: CompanyAggregate | null, scope: CompanyScope): CompanyAggregate | null {
  if (!current) return null;
  if (current.organizationId !== scope.organizationId || current.companyId !== scope.companyId ||
    !Number.isSafeInteger(current.revision) || current.revision < 1 || !Array.isArray(current.versions)) fail('COMPANY_STORE_CORRUPT');
  for (const v of current.versions)
    if (companyHash(v.company) !== v.contentHash || v.company.dataClassification !== 'synthetic' ||
      (['published', 'archived'].includes(v.state) && (v.review?.decision !== 'approve' || !v.review.privacyReviewed))) fail('COMPANY_STORE_CORRUPT');
  return current;
}

export function companyLibraryService(deps: {repository: CompanyLibraryRepository; access: LaboratoryAccessSource; clock?: () => string}) {
  const clock = deps.clock ?? (() => new Date().toISOString());
  async function act(actor: string, action: CompanyAction, req: CompanyScope & {version: number; expectedRevision: number; requestId: string},
    opts: {input?: SimulatedCompanyInput; decision?: 'approve' | 'request_changes'; privacyReviewed?: boolean} = {}): Promise<CompanyReceipt> {
    if (!validId(actor) || !validId(req?.organizationId) || !validId(req.companyId) || !validId(req.requestId) ||
      !Number.isSafeInteger(req.version) || req.version < 1 || req.version > 100 ||
      !Number.isSafeInteger(req.expectedRevision) || req.expectedRevision < 0) fail('INVALID_COMPANY_REQUEST');
    const scope = {organizationId: req.organizationId, companyId: req.companyId};
    const fingerprint = createHash('sha256').update(canonical({actor, action, req, opts: opts as unknown})).digest('hex');
    return deps.repository.transaction(scope, async raw => {
      await requireLaboratoryPermission(deps.access, actor, {organizationId: scope.organizationId}, permissionFor(action));
      const existing = integrity(raw, scope);
      const prior = existing && Object.hasOwn(existing.requests, req.requestId) ? existing.requests[req.requestId] : null;
      if (prior) {
        if (prior.actorId !== actor || prior.fingerprint !== fingerprint) fail('IDEMPOTENCY_CONFLICT');
        return {next: structuredClone(existing!), receipt: structuredClone(prior.receipt)};
      }
      if ((existing?.revision ?? 0) !== req.expectedRevision) fail('REVISION_CONFLICT');
      const agg: CompanyAggregate = existing ? structuredClone(existing) :
        {organizationId: scope.organizationId, companyId: scope.companyId, revision: 0, versions: [], audit: [], requests: Object.create(null)};
      let v = agg.versions.find(x => x.version === req.version);
      const from = v?.state ?? null, now = clock();
      if (!Number.isFinite(Date.parse(now))) fail('INVALID_COMPANY_CLOCK');
      if (action === 'save') {
        const company = configureSyntheticCompany(opts.input as SimulatedCompanyInput);
        if (!v) {
          if (req.version !== 1 || agg.versions.length) fail('FORK_REQUIRED');
          v = {version: 1, state: 'draft', company, contentHash: companyHash(company), createdBy: actor, lastEditedBy: actor, review: null, publishedAt: null};
          agg.versions.push(v);
        } else {
          if (v.state !== 'draft') fail('IMMUTABLE_COMPANY_VERSION');
          v.company = company; v.contentHash = companyHash(company); v.lastEditedBy = actor; v.review = null;
        }
      } else if (action === 'fork') {
        const prev = agg.versions.find(x => x.version === req.version - 1);
        if (v || req.version < 2 || !prev || !['published', 'archived'].includes(prev.state)) fail('INVALID_FORK');
        v = {version: req.version, state: 'draft', company: structuredClone(prev.company), contentHash: prev.contentHash,
          createdBy: actor, lastEditedBy: actor, review: null, publishedAt: null};
        agg.versions.push(v);
      } else {
        if (!v) fail('NOT_FOUND');
        if (action === 'submit_review') { if (v.state !== 'draft') fail('INVALID_COMPANY_TRANSITION'); v.state = 'in_review'; }
        else if (action === 'review') {
          if (v.state !== 'in_review' || v.review?.decision === 'approve') fail('INVALID_COMPANY_TRANSITION');
          if (actor === v.createdBy || actor === v.lastEditedBy) fail('SEPARATION_OF_DUTIES');
          if (!['approve', 'request_changes'].includes(opts.decision as string) || typeof opts.privacyReviewed !== 'boolean') fail('INVALID_COMPANY_REVIEW');
          if (opts.decision === 'approve' && !opts.privacyReviewed) fail('PRIVACY_REVIEW_REQUIRED');
          v.review = {reviewerId: actor, decision: opts.decision!, privacyReviewed: opts.privacyReviewed, at: now};
          if (opts.decision === 'request_changes') v.state = 'draft';
        } else if (action === 'publish') {
          if (v.state !== 'in_review' || v.review?.decision !== 'approve' || !v.review.privacyReviewed) fail('HUMAN_APPROVAL_REQUIRED');
          v.state = 'published'; v.publishedAt = now;
        } else if (action === 'archive') { if (v.state !== 'published') fail('INVALID_COMPANY_TRANSITION'); v.state = 'archived'; }
      }
      agg.revision++;
      agg.audit.push({sequence: agg.revision, action, actorId: actor, requestId: req.requestId, version: req.version, from, to: v!.state, at: now, contentHash: v!.contentHash});
      const receipt: CompanyReceipt = {organizationId: scope.organizationId, companyId: scope.companyId, version: req.version,
        state: v!.state, revision: agg.revision, contentHash: v!.contentHash};
      agg.requests[req.requestId] = {actorId: actor, fingerprint, receipt: structuredClone(receipt)};
      await requireLaboratoryPermission(deps.access, actor, {organizationId: scope.organizationId}, permissionFor(action));
      return {next: agg, receipt};
    });
  }
  type Req = CompanyScope & {version: number; expectedRevision: number; requestId: string};
  return {
    async read(actor:string,scope:CompanyScope){
      await requireLaboratoryPermission(deps.access,actor,scope,'read');
      const current=integrity(await deps.repository.read(scope),scope);
      await requireLaboratoryPermission(deps.access,actor,scope,'read');
      return current?{revision:current.revision,versions:structuredClone(current.versions),
        audit:current.audit.map(({sequence,version,action,actorId,at,from,to})=>({sequence,version,action,actorId,at,from,to}))}:null;
    },
    save: (actor: string, req: Req, input: SimulatedCompanyInput) => act(actor, 'save', req, {input}),
    submitForReview: (actor: string, req: Req) => act(actor, 'submit_review', req),
    review: (actor: string, req: Req, decision: 'approve' | 'request_changes', privacyReviewed: boolean) => act(actor, 'review', req, {decision, privacyReviewed}),
    publish: (actor: string, req: Req) => act(actor, 'publish', req),
    archive: (actor: string, req: Req) => act(actor, 'archive', req),
    fork: (actor: string, req: Req) => act(actor, 'fork', req),
    /** Resolve a reference a scenario cites: only an exact published snapshot is returned. */
    async resolve(actor: string, organizationId: string, ref: CompanyReference): Promise<SimulatedCompany | null> {
      if (!validId(actor) || !validId(organizationId) || !ref || !validId(ref.companyId) || !Number.isSafeInteger(ref.version) ||
        typeof ref.contentHash !== 'string' || !/^[0-9a-f]{64}$/.test(ref.contentHash)) fail('INVALID_COMPANY_REFERENCE');
      await requireLaboratoryPermission(deps.access, actor, {organizationId}, 'read');
      const agg = integrity(await deps.repository.read({organizationId, companyId: ref.companyId}), {organizationId, companyId: ref.companyId});
      const v = agg?.versions.find(x => x.version === ref.version);
      const out = v && v.state === 'published' && v.contentHash === ref.contentHash ? structuredClone(v.company) : null;
      await requireLaboratoryPermission(deps.access, actor, {organizationId}, 'read');
      return out;
    },
  };
}

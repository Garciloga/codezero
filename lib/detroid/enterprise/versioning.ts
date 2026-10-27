import {createHash} from 'node:crypto';
import {requireLaboratoryPermission} from './access.ts';
import {prepareCorporateScenarioDraft, type ApprovedTemplateRegistry, type PreparedCorporateDraft, type ScenarioEditorInput} from './editor.ts';
import type {EditorialState, LaboratoryAccessSource, LaboratoryPermission, ScopedResource} from './contracts.ts';

export type EditorialDecision = 'approve' | 'request_changes';
export type EditorialAction = 'save' | 'validate' | 'submit_review' | 'review' | 'publish' | 'archive' | 'fork';
export type EditorialRequest = ScopedResource & {
  scenarioId: string;
  version: number;
  /** Global aggregate revision. Check in the same transaction as the append. */
  expectedRevision: number;
  requestId: string;
};
export type EditorialReviewRecord = {
  reviewerId: string;
  decision: EditorialDecision;
  rationale: string;
  privacyReviewed: boolean;
  at: string;
};
export type EditorialVersion = {
  version: number;
  state: EditorialState;
  content: PreparedCorporateDraft;
  contentHash: string;
  createdBy: string;
  lastEditedBy: string;
  review: EditorialReviewRecord | null;
  publishedAt: string | null;
  archivedAt: string | null;
};
export type EditorialAuditEvent = {
  sequence: number;
  organizationId: string;
  scenarioId: string;
  version: number;
  action: EditorialAction;
  actorId: string;
  requestId: string;
  from: EditorialState | null;
  to: EditorialState;
  at: string;
  contentHash: string;
};
export type EditorialReceipt = {
  organizationId: string;
  scenarioId: string;
  version: number;
  state: EditorialState;
  aggregateRevision: number;
  contentHash: string;
  auditSequence: number;
};
export type EditorialIdempotencyRecord = {
  actorId: string;
  fingerprint: string;
  receipt: EditorialReceipt;
};
export type EditorialAggregate = {
  organizationId: string;
  scenarioId: string;
  teamId: string | null;
  revision: number;
  versions: EditorialVersion[];
  audit: EditorialAuditEvent[];
  requests: Record<string, EditorialIdempotencyRecord>;
};
export interface EditorialJournalRepository {
  /** Must be ONE SERIALIZABLE database transaction scoped by (organizationId,scenarioId).
   * Lock the aggregate before invoking work, commit next/audit/idempotency together,
   * and roll back if work rejects. A client-side SELECT+UPDATE is NOT compliant.
   * Both current and next must be cloned/serialized, never exposed by reference.
   */
  transaction<T>(resource: ScopedResource & {scenarioId: string}, work: (
    current: EditorialAggregate | null,
  ) => Promise<{next: EditorialAggregate; receipt: T}>): Promise<T>;
  /** Read must be RLS-filtered for this exact tenant, not service-role unscoped. */
  read(resource: ScopedResource & {scenarioId: string}): Promise<EditorialAggregate | null>;
}

const ID = /^[A-Za-z0-9_-]{1,100}$/;
function validId(value: unknown): value is string { return typeof value === 'string' && ID.test(value) && !['__proto__', 'constructor', 'prototype'].includes(value); }
function fail(code: string): never { throw new Error(code); }
function clone<T>(value: T): T { return structuredClone(value); }
function canonical(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') { if (!Number.isFinite(value)) fail('INVALID_EDITORIAL_CONTENT'); return JSON.stringify(value); }
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).filter(k => (value as Record<string,unknown>)[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonical((value as Record<string,unknown>)[k])).join(',') + '}';
  fail('INVALID_EDITORIAL_CONTENT');
}
/** Content-addressed snapshots: hashing is reproducible independent of object key insertion order. */
export function editorialHash(content: PreparedCorporateDraft): string {
  return createHash('sha256').update(canonical(content)).digest('hex');
}
function fingerprint(value: unknown): string {
  return createHash('sha256').update(canonical(value)).digest('hex');
}
function checkRequest(actorId: string, r: EditorialRequest) {
  if (!validId(actorId) || !validId(r?.organizationId) || !validId(r.scenarioId) ||
      (r.teamId != null && !validId(r.teamId)) || !validId(r.requestId) ||
      !Number.isSafeInteger(r.version) || r.version < 1 || r.version > 100 ||
      !Number.isSafeInteger(r.expectedRevision) || r.expectedRevision < 0) fail('INVALID_EDITORIAL_REQUEST');
}
function validTime(value: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) || !Number.isFinite(Date.parse(value))) fail('INVALID_EDITORIAL_CLOCK');
  return value;
}
function safeRationale(value: string): string {
  if (typeof value !== 'string') fail('INVALID_EDITORIAL_REVIEW');
  const result = value.normalize('NFC').trim();
  if ([...result].length < 15 || [...result].length > 1500 || /[\p{Cc}\p{Cf}<>]/u.test(result) || /(?:[^\s@]+@[^\s@]+\.[^\s@]+)|(?:https?:\/\/\S+)|(?:\+?\d[\d\s().-]{7,}\d)/iu.test(result)) fail('INVALID_EDITORIAL_REVIEW');
  return result;
}
function integrity(current: EditorialAggregate | null, r: EditorialRequest): EditorialAggregate | null {
  if (!current) return null;
  if (current.organizationId !== r.organizationId || current.scenarioId !== r.scenarioId || current.teamId !== (r.teamId ?? null) ||
      !Number.isSafeInteger(current.revision) || current.revision < 1 || !Array.isArray(current.versions) || !Array.isArray(current.audit) ||
      !current.requests || typeof current.requests !== 'object') fail('EDITORIAL_STORE_CORRUPT');
  if (new Set(current.versions.map(x => x.version)).size !== current.versions.length) fail('EDITORIAL_STORE_CORRUPT');
  for (const v of current.versions) {
    if (v.content.organizationId !== current.organizationId || v.content.id !== current.scenarioId ||
        v.content.teamId !== current.teamId || v.content.version !== v.version ||
        editorialHash(v.content) !== v.contentHash ||
        v.content.state !== 'draft' ||
        ((v.state === 'published' || v.state === 'archived') && (!v.publishedAt || v.review?.decision !== 'approve' || !v.review.privacyReviewed))) fail('EDITORIAL_STORE_CORRUPT');
  }
  return current;
}
function permissionFor(action: EditorialAction): LaboratoryPermission {
  switch(action) {
    case 'save': case 'validate': case 'submit_review': case 'fork': return 'edit';
    case 'review': return 'review';
    case 'publish': case 'archive': return 'publish';
  }
}

/** Pure mutation decision orchestrated inside the adapter's atomic transaction. */
export function editorialService(deps: {
  repository: EditorialJournalRepository;
  access: LaboratoryAccessSource;
  templates: ApprovedTemplateRegistry;
  clock?: () => string;
}) {
  const clock = deps.clock ?? (() => new Date().toISOString());
  async function act(
    authenticatedActorId: string,
    action: EditorialAction,
    request: EditorialRequest,
    options: {draft?: ScenarioEditorInput; decision?: EditorialDecision; rationale?: string; privacyReviewed?: boolean} = {},
  ): Promise<EditorialReceipt> {
    checkRequest(authenticatedActorId, request);
    const scope = {organizationId: request.organizationId,teamId:request.teamId ?? null,scenarioId:request.scenarioId};
    // No authorization cache is allowed across requests. Adapter MUST revalidate again
    // under the transaction/locking boundary, not just at the HTTP handler layer.
    return deps.repository.transaction(scope, async raw => {
      await requireLaboratoryPermission(deps.access, authenticatedActorId, scope, permissionFor(action));
      const existing = integrity(raw,request);
      const requestFingerprint = fingerprint({authenticatedActorId, action, request, options});
      const replay = Object.prototype.hasOwnProperty.call(existing?.requests ?? {}, request.requestId)
        ? existing!.requests[request.requestId] : null;
      if (replay) {
        if (replay.actorId !== authenticatedActorId || replay.fingerprint !== requestFingerprint) fail('IDEMPOTENCY_CONFLICT');
        return {next: clone(existing!), receipt:clone(replay.receipt)};
      }
      if ((existing?.revision ?? 0) !== request.expectedRevision) fail('REVISION_CONFLICT');
      const aggregate: EditorialAggregate = existing ? clone(existing) : {
        organizationId:scope.organizationId,scenarioId:scope.scenarioId,teamId:scope.teamId,
        revision:0,versions:[],audit:[],requests:Object.create(null) as Record<string,EditorialIdempotencyRecord>,
      };
      let v = aggregate.versions.find(item => item.version === request.version);
      const from = v?.state ?? null;
      const now = validTime(clock());
      if (action === 'save') {
        if (!options.draft || options.draft.id !== request.scenarioId || options.draft.version !== request.version) fail('INVALID_EDITORIAL_CONTENT');
        if (!v && (request.version !== 1 || aggregate.versions.length !== 0)) fail('FORK_REQUIRED');
        if (v && v.state !== 'draft') fail('IMMUTABLE_EDITORIAL_VERSION');
        const draft = await prepareCorporateScenarioDraft(authenticatedActorId,scope,options.draft,{access:deps.access,templates:deps.templates});
        if (v) {v.content=draft;v.contentHash=editorialHash(draft);v.lastEditedBy=authenticatedActorId;v.review=null;}
        else {
          v={version:request.version,state:'draft',content:draft,contentHash:editorialHash(draft),
            createdBy:authenticatedActorId,lastEditedBy:authenticatedActorId,review:null,publishedAt:null,archivedAt:null};
          aggregate.versions.push(v);
        }
      } else if (action === 'fork') {
        if (v || request.version < 2 || request.version > 100) fail('INVALID_FORK');
        const previous = aggregate.versions.find(item => item.version === request.version-1);
        if (!previous || !['published','archived'].includes(previous.state)) fail('INVALID_FORK');
        // Fork the exact approved, editorially reviewed snapshot into the next version.
        const copied = clone(previous.content);
        const input: ScenarioEditorInput = {
          ...copied, organizationId:scope.organizationId,teamId:scope.teamId,id:scope.scenarioId,
          version:request.version,templateId:copied.template.id,templateVersion:copied.template.version,
          sourceDeclaration:'synthetic',scenario:{...copied.scenario,version:request.version},
        };
        const draft = await prepareCorporateScenarioDraft(authenticatedActorId,scope,input,{access:deps.access,templates:deps.templates});
        v={version:request.version,state:'draft',content:draft,contentHash:editorialHash(draft),
          createdBy:authenticatedActorId,lastEditedBy:authenticatedActorId,review:null,publishedAt:null,archivedAt:null};
        aggregate.versions.push(v);
      } else {
        if (!v) fail('NOT_FOUND');
        if (action === 'validate') {
          if(v.state !== 'draft') fail('INVALID_EDITORIAL_TRANSITION');
          v.state='validated';v.review=null;
        } else if(action === 'submit_review') {
          if(v.state !== 'validated') fail('INVALID_EDITORIAL_TRANSITION');
          v.state='in_review';
        } else if(action === 'review') {
          if(v.state !== 'in_review' || v.review?.decision === 'approve') fail('INVALID_EDITORIAL_TRANSITION');
          if(authenticatedActorId === v.createdBy || authenticatedActorId === v.lastEditedBy) fail('SEPARATION_OF_DUTIES');
          if(!['approve','request_changes'].includes(options.decision as string) || typeof options.privacyReviewed !== 'boolean') fail('INVALID_EDITORIAL_REVIEW');
          if(options.decision === 'approve' && options.privacyReviewed !== true) fail('PRIVACY_REVIEW_REQUIRED');
          v.review={reviewerId:authenticatedActorId, decision:options.decision!,
            rationale:safeRationale(options.rationale as string),privacyReviewed:options.privacyReviewed,at:now};
          if(options.decision === 'request_changes') v.state='draft';
        } else if(action === 'publish') {
          if(v.state !== 'in_review' || v.review?.decision !== 'approve' || !v.review.privacyReviewed) fail('HUMAN_APPROVAL_REQUIRED');
          if(v.review.reviewerId === v.createdBy || v.review.reviewerId === v.lastEditedBy) fail('SEPARATION_OF_DUTIES');
          v.state='published';v.publishedAt=now;
        } else if(action === 'archive') {
          if(v.state !== 'published') fail('INVALID_EDITORIAL_TRANSITION');
          v.state='archived';v.archivedAt=now;
        }
      }
      aggregate.revision += 1;
      const audit: EditorialAuditEvent = {
        sequence:aggregate.revision,organizationId:scope.organizationId,scenarioId:scope.scenarioId,
        version:request.version,action,actorId:authenticatedActorId,requestId:request.requestId,
        from,to:v!.state,at:now,contentHash:v!.contentHash,
      };
      aggregate.audit.push(audit);
      const receipt: EditorialReceipt = {
        organizationId:scope.organizationId,scenarioId:scope.scenarioId,version:request.version,
        state:v!.state,aggregateRevision:aggregate.revision,contentHash:v!.contentHash,auditSequence:audit.sequence,
      };
      aggregate.requests[request.requestId]={actorId:authenticatedActorId,fingerprint:requestFingerprint,receipt:clone(receipt)};
      // Template lookups and editor preparation can outlast the original grant.
      // Abort the atomic journal transaction if authorization changed mid-operation.
      await requireLaboratoryPermission(deps.access, authenticatedActorId, scope, permissionFor(action));
      return {next:aggregate, receipt};
    });
  }
  async function read(authenticatedActorId:string, resource:ScopedResource & {scenarioId:string;version:number}):Promise<EditorialVersion|null> {
    const check:EditorialRequest={...resource,expectedRevision:0,requestId:'read'};
    checkRequest(authenticatedActorId,check);
    await requireLaboratoryPermission(deps.access,authenticatedActorId,resource,'read');
    const current = integrity(await deps.repository.read(resource),check);
    const result = clone(current?.versions.find(v=>v.version===resource.version)??null);
    await requireLaboratoryPermission(deps.access,authenticatedActorId,resource,'read');
    return result;
  }
  return {
    save:(actor:string,request:EditorialRequest,draft:ScenarioEditorInput)=>act(actor,'save',request,{draft}),
    validate:(actor:string,request:EditorialRequest)=>act(actor,'validate',request),
    submitForReview:(actor:string,request:EditorialRequest)=>act(actor,'submit_review',request),
    review:(actor:string,request:EditorialRequest,decision:EditorialDecision,rationale:string,privacyReviewed:boolean)=>act(actor,'review',request,{decision,rationale,privacyReviewed}),
    publish:(actor:string,request:EditorialRequest)=>act(actor,'publish',request),
    archive:(actor:string,request:EditorialRequest)=>act(actor,'archive',request),
    fork:(actor:string,request:EditorialRequest)=>act(actor,'fork',request),
    read,
  };
}

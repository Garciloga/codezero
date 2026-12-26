import {createHash, randomBytes} from 'node:crypto';
import {COMPETENCIES, type CompetencyEvidence, type CompetencyKey} from '../../competency-matrix.ts';
import {isValidated} from '../../validated-evidence.ts';
import {prepareSkillProof, type VerifiedEvidenceFact} from './skillproof.ts';

/**
 * Garciloga Evolution · Frente 9. Application layer around the domain ported from PR #293.
 * SQL (migration 20261103120000) is the authority for every write; this module computes
 * eligibility from canonical evidence, builds bounded RPC calls and handles share tokens.
 * Classes stay distinct: an approved SkillProof is a human validation, never a formal certificate.
 */
export const REVIEW_REASONS = ['independent-review', 'insufficient-evidence', 'evidence-withdrawn', 'scope-mismatch'] as const;
export type ReviewReason = typeof REVIEW_REASONS[number];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEYS = Object.keys(COMPETENCIES) as CompetencyKey[];

/** Canonical evidence → the domain's verified facts (history rows are immutable: revision 1). */
export function toVerifiedFacts(evidence: readonly (CompetencyEvidence & {reviewed_by?: string | null})[], key: CompetencyKey): VerifiedEvidenceFact[] {
  return evidence.filter(e => isValidated(e) && Object.hasOwn(e.competency_scores ?? {}, key) && e.organization_id && e.reviewed_by)
    .map(e => ({evidenceId: e.id, organizationId: e.organization_id!, subjectUserId: e.user_id, competencyId: key,
      createdAt: new Date(e.observed_at).toISOString().replace(/\.\d{3}Z$/, 'Z'), verifiedAt: new Date(e.observed_at).toISOString().replace(/\.\d{3}Z$/, 'Z'),
      verifiedByUserId: e.reviewed_by!, status: 'verified' as const, revision: 1}));
}

export type Eligibility = {key: CompetencyKey; evidenceIds: string[]; cases: number};
/** Competencies with >=2 validated evidence from >=2 independent cases, reviewed by someone else. Mirrors skillproof_evidence_ok. */
export function eligibleCompetencies(evidence: readonly (CompetencyEvidence & {reviewed_by?: string | null})[], subject: string, organizationId: string, now = new Date()): Eligibility[] {
  const out: Eligibility[] = [];
  for (const key of KEYS) {
    const rows = evidence.filter(e => e.user_id === subject && e.organization_id === organizationId);
    const facts = toVerifiedFacts(rows, key).filter(f => f.verifiedByUserId !== subject);
    const byCase = new Map<string, string>();
    for (const f of facts) { const ind = rows.find(r => r.id === f.evidenceId)!.independent_key; if (!byCase.has(ind)) byCase.set(ind, f.evidenceId); }
    if (byCase.size < 2) continue;
    const ids = [...byCase.values()].slice(0, 50);
    const check = prepareSkillProof({organizationId, subjectUserId: subject, competencyId: key, reviewedAt: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
      evidence: facts.filter(f => ids.includes(f.evidenceId))});
    if (check.ok) out.push({key, evidenceIds: [...check.value.evidenceIds], cases: byCase.size});
  }
  return out;
}

export function newShareToken(): {token: string; hash: Buffer} {
  const token = randomBytes(32).toString('base64url');
  return {token, hash: tokenHash(token)!};
}
export function tokenHash(token: unknown): Buffer | null {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token) ? createHash('sha256').update(token).digest() : null;
}
export const pgBytea = (b: Buffer) => '\\x' + b.toString('hex');

export type ProofAction =
  | {action: 'request'; organizationId: string; competency: CompetencyKey; evidence: string[]}
  | {action: 'review'; proofId: string; revision: number; decision: 'approve' | 'reject' | 'revoke'; reason: ReviewReason}
  | {action: 'link'; proofId: string; days: number; showHolder: boolean}
  | {action: 'revoke_link'; linkId: string};
export function decodeProofForm(f: {get(k: string): unknown; getAll(k: string): unknown[]}): ProofAction | null {
  const action = String(f.get('action') ?? '');
  if (action === 'request') {
    const organizationId = String(f.get('organization_id') ?? ''), competency = String(f.get('competency') ?? ''), evidence = f.getAll('evidence').map(String);
    return UUID.test(organizationId) && KEYS.includes(competency as CompetencyKey) && evidence.length >= 2 && evidence.length <= 50 &&
      evidence.every(e => UUID.test(e)) && new Set(evidence).size === evidence.length ? {action, organizationId, competency: competency as CompetencyKey, evidence} : null;
  }
  if (action === 'review') {
    const proofId = String(f.get('proof_id') ?? ''), revision = Number(f.get('revision')), decision = String(f.get('decision')), reason = String(f.get('reason'));
    return UUID.test(proofId) && Number.isInteger(revision) && revision >= 1 && ['approve', 'reject', 'revoke'].includes(decision) && (REVIEW_REASONS as readonly string[]).includes(reason)
      ? {action, proofId, revision, decision: decision as 'approve' | 'reject' | 'revoke', reason: reason as ReviewReason} : null;
  }
  if (action === 'link') {
    const proofId = String(f.get('proof_id') ?? ''), days = Number(f.get('days'));
    return UUID.test(proofId) && [7, 30, 90].includes(days) ? {action, proofId, days, showHolder: f.get('show_holder') === 'on'} : null;
  }
  if (action === 'revoke_link') { const linkId = String(f.get('link_id') ?? ''); return UUID.test(linkId) ? {action, linkId} : null; }
  return null;
}
export function proofRpc(actorId: string, a: ProofAction, hash?: Buffer): {fn: string; args: Record<string, unknown>} {
  if (!UUID.test(actorId)) throw new Error('FORBIDDEN');
  switch (a.action) {
    case 'request': return {fn: 'request_skillproof', args: {p_actor: actorId, p_org: a.organizationId, p_competency: a.competency, p_evidence: a.evidence}};
    case 'review': return {fn: 'review_skillproof', args: {p_actor: actorId, p_proof: a.proofId, p_expected_revision: a.revision, p_decision: a.decision, p_reason: a.reason}};
    case 'link': if (!hash || hash.length !== 32) throw new Error('INVALID_INPUT');
      return {fn: 'create_skillproof_link', args: {p_actor: actorId, p_proof: a.proofId, p_token_hash: pgBytea(hash), p_days: a.days, p_show_holder: a.showHolder}};
    case 'revoke_link': return {fn: 'revoke_skillproof_link', args: {p_actor: actorId, p_link: a.linkId}};
  }
}
const ERRORS = ['FORBIDDEN', 'NOT_FOUND', 'INVALID_EVIDENCE', 'PROOF_EXISTS', 'STALE_REVISION', 'STALE_EVIDENCE', 'INVALID_TRANSITION', 'INVALID_INPUT', 'TOO_MANY_LINKS'] as const;
export type ProofError = typeof ERRORS[number] | 'UNAVAILABLE';
export const proofError = (m: unknown): ProofError => ERRORS.find(k => String(m ?? '').includes(k)) ?? 'UNAVAILABLE';

export type Verification = {state: 'valid' | 'revoked' | 'expired' | 'not_found'; competency?: string; approved_at?: string; expires_at?: string; evidence_count?: number; organization?: string; holder?: string | null};
export function parseVerification(v: unknown): Verification {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const state = ['valid', 'revoked', 'expired', 'not_found'].includes(String(o.state)) ? o.state as Verification['state'] : 'not_found';
  if (state === 'not_found') return {state};
  return {state, competency: KEYS.includes(o.competency as CompetencyKey) ? String(o.competency) : undefined, approved_at: typeof o.approved_at === 'string' ? o.approved_at : undefined,
    expires_at: typeof o.expires_at === 'string' ? o.expires_at : undefined, evidence_count: Number.isInteger(o.evidence_count) ? Number(o.evidence_count) : undefined,
    organization: typeof o.organization === 'string' ? o.organization : undefined, holder: typeof o.holder === 'string' ? o.holder : null};
}
export function skillproofLinksEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_SKILLPROOF_LINKS === '1';
}

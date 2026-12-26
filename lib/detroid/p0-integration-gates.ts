/**
 * P0 integration evidence gate for Garciloga Prisma (internal: Detroid).
 * Pure read-only assessment. A PASS here never authorizes merge or deployment.
 *
 * Real authentication, RLS, human approval and release checks MUST be performed
 * by their owning services. Do not pass browser-provided attestations here.
 */
export const P0_GATE_IDS = [
  'six_fronts_reconciled',
  'typescript',
  'next_build',
  'unit_regression',
  'real_session_auth',
  'tenant_rls',
  'postgres_concurrency',
  'academic_human_review',
  'browser_e2e',
  'android_device',
] as const;

export type P0GateId = typeof P0_GATE_IDS[number];
export type P0GateStatus = 'PASS' | 'FAIL' | 'BLOCKED' | 'NOT_RUN';
export type P0GateEvidence = {
  gate: P0GateId;
  status: P0GateStatus;
  revision: string;
  report: string;
  checkedAt: string;
  environment: 'qa' | 'sandbox';
};
export type P0GateAssessment = {
  gate: P0GateId;
  status: P0GateStatus;
  reason: 'VERIFIED' | 'MISSING' | 'INVALID' | 'STALE' | 'REVISION_MISMATCH' | 'EXPIRED' | 'DUPLICATED';
};
export type P0IntegrationAssessment = {
  candidateRevision: string;
  readyForReview: boolean;
  invalidInput: boolean;
  passed: number;
  total: number;
  gates: P0GateAssessment[];
};

const SHA = /^[a-f0-9]{40}$/;
const UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const STATUSES: readonly string[] = ['PASS', 'FAIL', 'BLOCKED', 'NOT_RUN'];
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const GATES: readonly string[] = P0_GATE_IDS;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function assessP0Integration(
  candidateRevision: string,
  evidence: readonly unknown[],
  now: Date = new Date(),
): P0IntegrationAssessment {
  // When input is invalid, never consider any individual PASS as sufficient.
  const validCandidate = SHA.test(candidateRevision);
  const validNow = Number.isFinite(now.getTime());
  let invalidInput = !validCandidate || !validNow;
  const byId = new Map<string, Record<string, unknown>>();
  const duplicates = new Set<string>();

  for (const item of evidence) {
    if (!isRecord(item) || typeof item.gate !== 'string' || !GATES.includes(item.gate)) {
      invalidInput = true;
      continue;
    }
    if (byId.has(item.gate)) {
      invalidInput = true;
      duplicates.add(item.gate);
    } else {
      byId.set(item.gate, item);
    }
  }

  const gates: P0GateAssessment[] = P0_GATE_IDS.map(gate => {
    const item = byId.get(gate);
    if (!item) return { gate, status: 'BLOCKED', reason: 'MISSING' };
    if (duplicates.has(gate)) return { gate, status: 'BLOCKED', reason: 'DUPLICATED' };
    if (item.revision !== candidateRevision) return { gate, status: 'BLOCKED', reason: 'REVISION_MISMATCH' };
    if (
      !validCandidate || !validNow || !SHA.test(String(item.revision)) ||
      typeof item.report !== 'string' || !item.report.trim() ||
      !['qa', 'sandbox'].includes(String(item.environment)) ||
      typeof item.checkedAt !== 'string' || !UTC.test(item.checkedAt) ||
      !STATUSES.includes(String(item.status))
    ) return { gate, status: 'BLOCKED', reason: 'INVALID' };
    const checkedAt = Date.parse(item.checkedAt);
    if (!Number.isFinite(checkedAt) || checkedAt > now.getTime()) {
      return { gate, status: 'BLOCKED', reason: 'INVALID' };
    }
    if (now.getTime() - checkedAt > MAX_AGE_MS) {
      return { gate, status: 'BLOCKED', reason: 'EXPIRED' };
    }
    if (item.status !== 'PASS') {
      return { gate, status: item.status as P0GateStatus, reason: 'STALE' };
    }
    return { gate, status: 'PASS', reason: 'VERIFIED' };
  });
  const passed = gates.filter(gate => gate.status === 'PASS').length;
  return {
    candidateRevision,
    readyForReview: !invalidInput && passed === P0_GATE_IDS.length,
    invalidInput,
    passed,
    total: P0_GATE_IDS.length,
    gates,
  };
}

/** Boarding is a development review, not release certification. Keep the legacy
 * validation assessment intact: missing QA/E2E must never become fabricated PASS.
 * Records are prepared by the release owner from the pinned Git diff.
 */
export const BOARDING_DELIVERABLES = [
 'code','integration','contracts','migrations','architecture','known_errors',
 'commits','branch','draft_pr','installation','rollback','external_pending','safe_flags',
] as const;
export type BoardingDeliverable=typeof BOARDING_DELIVERABLES[number];
export function assessP0Boarding(candidateRevision:string,records:readonly {
 deliverable:BoardingDeliverable;revision:string;complete:boolean;reference:string;
}[],validation:readonly unknown[]=[],now=new Date()){
 const certification=assessP0Integration(candidateRevision,validation,now);
 const invalid=!SHA.test(candidateRevision)||records.some(row=>!row||
  !BOARDING_DELIVERABLES.includes(row.deliverable)||row.revision!==candidateRevision||
  typeof row.reference!=='string'||!row.reference.trim()||typeof row.complete!=='boolean')||
  new Set(records.map(row=>row.deliverable)).size!==records.length;
 const pending=BOARDING_DELIVERABLES.filter(key=>!records.some(row=>row.deliverable===key&&row.complete===true));
 return {candidateRevision,readyForBoarding:!invalid&&pending.length===0,
  invalidInput:invalid,pending,certification,productionApproved:false as const};
}

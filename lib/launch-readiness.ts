/**
 * Plataforma y lanzamiento (F10–F14): fail-closed release gate catalog and evaluator.
 * Pure module — no I/O, no credentials — so it runs locally, in tests and in any runner.
 * Rules mirrored from the owner's governance (Notion · Garciloga 360°):
 *  - Evidence only counts for the exact 40-hex SHA being released; other SHAs are "stale".
 *  - Optional gates (GitHub Actions #85) never enter the denominator nor block the launch.
 *  - A suite total is a single record; counted gates need passed === total >= minimum.
 *  - Human reviews need a named reviewer; artifact hashes may not be reused across gates.
 *  - GO requires every mandatory gate PASS, ending with explicit owner authorization.
 */
export type LaunchFrontKey = 'F10' | 'F11' | 'F12' | 'F13' | 'F14';
export type GateKind = 'local' | 'qa' | 'human' | 'owner';
export type EvidenceStatus = 'pass' | 'fail' | 'blocked' | 'skipped';
export type GateState = 'pass' | 'fail' | 'blocked' | 'pending' | 'stale' | 'invalid';

export type LaunchGate = {
  id: string;
  front: LaunchFrontKey;
  title: string;
  kind: GateKind;
  mandatory: boolean;
  /** Local command the runner executes (kind === 'local'). */
  command?: string;
  /** Minimum total of scenarios/checks for counted gates. */
  minimumTotal?: number;
  reference?: string;
};

export type LaunchEvidence = {
  gateId: string;
  sha: string;
  status: EvidenceStatus;
  recordedAt: string;
  source: string;
  passed?: number;
  total?: number;
  reviewer?: string;
  artifactSha256?: string;
  note?: string;
};

export const LAUNCH_FRONTS: Record<LaunchFrontKey, string> = {
  F10: 'Infrastructure',
  F11: 'Academy and GRC',
  F12: 'Android and mobile',
  F13: 'Legal and commercial',
  F14: 'QA and launch'
};

export const LAUNCH_GATES: readonly LaunchGate[] = [
  {id: 'F10-CLEAN-TREE', front: 'F10', title: 'Clean checkout at the exact SHA', kind: 'local', mandatory: true, command: 'git status --porcelain'},
  {id: 'F10-DEPENDENCY-AUDIT', front: 'F10', title: 'npm audit without high vulnerabilities', kind: 'local', mandatory: true, command: 'npm audit --omit=dev --audit-level=high'},
  {id: 'F10-TYPECHECK', front: 'F10', title: 'TypeScript passes', kind: 'local', mandatory: true, command: 'npm run typecheck'},
  {id: 'F10-BUILD', front: 'F10', title: 'Next build at the SHA', kind: 'local', mandatory: true, command: 'npm run build'},
  {id: 'F10-PLATFORM-CONFIG', front: 'F10', title: 'Security headers and preview exclusions', kind: 'local', mandatory: true, command: 'static:platform-config', reference: 'https://github.com/Garciloga/codezero/issues/125'},
  {id: 'F10-GITHUB-ACTIONS', front: 'F10', title: 'GitHub Actions CI (optional, after first customers)', kind: 'qa', mandatory: false, reference: 'https://github.com/Garciloga/codezero/issues/85'},
  {id: 'F11-CURRICULUM-AUDIT', front: 'F11', title: 'Editorial audit of published positions', kind: 'local', mandatory: true, command: 'npm run audit:curriculum'},
  {id: 'F11-COURSE-CONTRACT', front: 'F11', title: 'Course/level/organization contract (#86) in QA', kind: 'qa', mandatory: true, reference: 'https://github.com/Garciloga/codezero/issues/86'},
  {id: 'F11-GRC-EDITORIAL', front: 'F11', title: 'Human editorial review of GRC', kind: 'human', mandatory: true},
  {id: 'F12-RELEASE-SOURCE', front: 'F12', title: 'Android release source: no debugging or secrets', kind: 'local', mandatory: true, command: 'static:android-release'},
  {id: 'F12-SIGNED-BUILD', front: 'F12', title: 'Commercially signed APK/AAB', kind: 'human', mandatory: true},
  {id: 'F12-PHYSICAL-QA', front: 'F12', title: 'Physical device QA', kind: 'qa', mandatory: true, minimumTotal: 1},
  {id: 'F13-LEGAL-PAGES', front: 'F13', title: 'Terms, privacy and refunds published', kind: 'local', mandatory: true, command: 'static:legal-pages'},
  {id: 'F13-LEGAL-REVIEW', front: 'F13', title: 'Legal review of policies', kind: 'human', mandatory: true},
  {id: 'F13-TAX-REVIEW', front: 'F13', title: 'Tax/CFDI review with an accountant', kind: 'human', mandatory: true},
  {id: 'F14-UNIT-SUITE', front: 'F14', title: 'Full branch unit suite', kind: 'local', mandatory: true, command: 'npm test'},
  {id: 'F14-E2E-ENTERPRISE', front: 'F14', title: 'Complete enterprise E2E scenarios', kind: 'qa', mandatory: true, minimumTotal: 35, reference: 'https://github.com/Garciloga/codezero/pull/76'},
  {id: 'F14-STRIPE-TEST', front: 'F14', title: 'Stripe Test charge and webhook', kind: 'qa', mandatory: true},
  {id: 'F14-ROLLBACK-DRILL', front: 'F14', title: 'Product rollback drill', kind: 'qa', mandatory: true},
  {id: 'F14-OWNER-AUTHORIZATION', front: 'F14', title: 'Explicit owner authorization', kind: 'owner', mandatory: true}
];

const SHA = /^[0-9a-f]{40}$/;
const HASH = /^[0-9a-f]{64}$/;

export type GateResult = {gate: LaunchGate; state: GateState; evidence?: LaunchEvidence; reason?: string};
export type FrontResult = {front: LaunchFrontKey; name: string; passed: number; mandatory: number; percent: number; gates: GateResult[]};
export type LaunchReport = {sha: string; decision: 'GO' | 'NO-GO'; passed: number; mandatory: number; percent: number; fronts: FrontResult[]; blockers: GateResult[]};

function validate(gate: LaunchGate, item: LaunchEvidence): string | undefined {
  if (Number.isNaN(Date.parse(item.recordedAt))) return 'recordedAt is not a date';
  if (!item.source?.trim()) return 'source is required';
  if (item.artifactSha256 !== undefined && !HASH.test(item.artifactSha256)) return 'artifactSha256 must be 64 hex characters';
  if ((gate.kind === 'human' || gate.kind === 'owner') && item.status === 'pass' && !item.reviewer?.trim()) return 'a named reviewer is required';
  if (gate.minimumTotal !== undefined && item.status === 'pass') {
    if (!Number.isInteger(item.total) || !Number.isInteger(item.passed)) return 'passed and total are required';
    if (item.total! < gate.minimumTotal) return `total must be at least ${gate.minimumTotal}`;
    if (item.passed !== item.total) return 'every scenario must pass';
  }
  if (item.passed !== undefined && item.total !== undefined && item.passed > item.total) return 'passed exceeds total';
  return undefined;
}

export function evaluateLaunch(sha: string, evidence: readonly LaunchEvidence[], gates: readonly LaunchGate[] = LAUNCH_GATES): LaunchReport {
  const exact = SHA.test(sha);
  const known = new Set(gates.map(g => g.id));
  const hashOwners = new Map<string, Set<string>>();
  for (const item of evidence) {
    if (!known.has(item.gateId) || item.sha !== sha || !item.artifactSha256) continue;
    hashOwners.set(item.artifactSha256, (hashOwners.get(item.artifactSha256) ?? new Set()).add(item.gateId));
  }
  const results = gates.map((gate): GateResult => {
    const own = evidence.filter(e => e.gateId === gate.id);
    if (!exact) return {gate, state: 'invalid', reason: 'release SHA must be 40 lowercase hex characters'};
    const current = own.filter(e => e.sha === sha).sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))[0];
    if (!current) return own.length ? {gate, state: 'stale', reason: 'evidence belongs to another SHA'} : {gate, state: 'pending'};
    const invalid = validate(gate, current);
    if (invalid) return {gate, state: 'invalid', evidence: current, reason: invalid};
    if (current.artifactSha256 && (hashOwners.get(current.artifactSha256)?.size ?? 0) > 1)
      return {gate, state: 'invalid', evidence: current, reason: 'artifact hash reused by another gate'};
    if (current.status === 'pass') return {gate, state: 'pass', evidence: current};
    if (current.status === 'skipped') return {gate, state: 'pending', evidence: current, reason: 'skipped is never a pass'};
    return {gate, state: current.status, evidence: current};
  });
  const owner = results.find(r => r.gate.kind === 'owner' && r.state === 'pass');
  if (owner) {
    const authorizedAt = Date.parse(owner.evidence!.recordedAt);
    const later = results.some(r => r !== owner && r.gate.mandatory && r.evidence && Date.parse(r.evidence.recordedAt) > authorizedAt);
    if (later) Object.assign(owner, {state: 'invalid', reason: 'authorization predates newer evidence; authorize again'});
  }
  const fronts = (Object.keys(LAUNCH_FRONTS) as LaunchFrontKey[]).map((front): FrontResult => {
    const list = results.filter(r => r.gate.front === front);
    const mandatory = list.filter(r => r.gate.mandatory);
    const passed = mandatory.filter(r => r.state === 'pass').length;
    return {front, name: LAUNCH_FRONTS[front], passed, mandatory: mandatory.length, percent: mandatory.length ? Math.floor((passed / mandatory.length) * 1000) / 10 : 0, gates: list};
  });
  const mandatory = results.filter(r => r.gate.mandatory);
  const blockers = mandatory.filter(r => r.state !== 'pass');
  const passed = mandatory.length - blockers.length;
  return {
    sha,
    decision: exact && blockers.length === 0 ? 'GO' : 'NO-GO',
    passed,
    mandatory: mandatory.length,
    percent: Math.floor((passed / mandatory.length) * 1000) / 10,
    fronts,
    blockers
  };
}

/** Text bar used by the runner and the Notion summary, e.g. ███░░░░░░░. */
export function progressBar(percent: number, width = 10): string {
  const filled = Math.max(0, Math.min(width, Math.floor((percent / 100) * width)));
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

/** Row shape of public.launch_gate_evidence (draft 20261021120000). */
export type LaunchEvidenceRow = {
  gate_id: string; sha: string; status: EvidenceStatus; recorded_at: string; source: string;
  passed: number | null; total: number | null; reviewer: string | null; artifact_sha256: string | null; note: string | null;
};

export function toEvidenceRow(e: LaunchEvidence): LaunchEvidenceRow {
  return {
    gate_id: e.gateId, sha: e.sha, status: e.status, recorded_at: e.recordedAt, source: e.source,
    passed: e.passed ?? null, total: e.total ?? null, reviewer: e.reviewer ?? null, artifact_sha256: e.artifactSha256 ?? null, note: e.note ?? null
  };
}

export function fromEvidenceRow(r: LaunchEvidenceRow): LaunchEvidence {
  const e: LaunchEvidence = {gateId: r.gate_id, sha: r.sha, status: r.status, recordedAt: r.recorded_at, source: r.source};
  if (r.passed !== null) e.passed = r.passed;
  if (r.total !== null) e.total = r.total;
  if (r.reviewer !== null) e.reviewer = r.reviewer;
  if (r.artifact_sha256 !== null) e.artifactSha256 = r.artifact_sha256;
  if (r.note !== null) e.note = r.note;
  return e;
}

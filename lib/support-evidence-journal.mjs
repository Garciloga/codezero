// Support-only evidence journal policy. No Storage mutations, emails or cross-domain reads.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA256 = /^[0-9a-f]{64}$/i;
export const SUPPORT_EVIDENCE_GRACE_HOURS = 48;
export const SUPPORT_EVIDENCE_REVIEW_LIMIT = 100;

const stamp = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(value)) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
};
const uuid = (value) => typeof value === 'string' && UUID.test(value);
const canonical = (value) => value.toLowerCase();
const safePath = (ownerId, evidenceId) => `${canonical(ownerId)}/${canonical(evidenceId)}.webp`;

/** Backend registers the exact image ID before uploading. No client-controlled file paths. */
export function prepareSupportEvidenceJournal(ownerId, evidenceId, sha256) {
  if (!uuid(ownerId) || !uuid(evidenceId) || typeof sha256 !== 'string' || !SHA256.test(sha256)) {
    throw new TypeError('INVALID_EVIDENCE_REGISTRATION');
  }
  return Object.freeze({ownerId: canonical(ownerId), evidenceId: canonical(evidenceId),
    sha256: canonical(sha256), storagePath: safePath(ownerId, evidenceId)});
}

/**
 * Classifies a bounded *database journal* sample against ticket references.
 * Unlinked means review only: storage existence and concurrent commits have not
 * been proven. A caller MUST NEVER interpret candidates as deletion approval.
 */
export function reviewSupportEvidenceJournal(rows, referencedPaths, asOf) {
  if (!Array.isArray(rows) || rows.length > SUPPORT_EVIDENCE_REVIEW_LIMIT ||
      !Array.isArray(referencedPaths) || referencedPaths.length > SUPPORT_EVIDENCE_REVIEW_LIMIT) {
    throw new TypeError('INVALID_EVIDENCE_BATCH');
  }
  const now = stamp(asOf);
  if (now === null) throw new TypeError('INVALID_REVIEW_TIME');
  const references = new Set();
  for (const path of referencedPaths) {
    if (typeof path !== 'string' || path.length > 120) throw new TypeError('INVALID_REFERENCE_PATH');
    references.add(path);
  }
  const seen = new Set();
  const report = {scanned: 0, linked: 0, gracePeriod: 0, reviewUnlinked: 0, pathsForManualReview: []};
  for (const row of rows) {
    if (!row || !uuid(row.owner_id) || !uuid(row.evidence_id) ||
        row.storage_path !== safePath(row.owner_id, row.evidence_id) ||
        typeof row.sha256 !== 'string' || !SHA256.test(row.sha256)) {
      throw new TypeError('INVALID_EVIDENCE_JOURNAL_ROW');
    }
    const created = stamp(row.created_at);
    if (created === null || created > now || seen.has(row.storage_path)) {
      throw new TypeError('INVALID_EVIDENCE_JOURNAL_ROW');
    }
    seen.add(row.storage_path);
    report.scanned++;
    if (references.has(row.storage_path)) report.linked++;
    else if (now - created < SUPPORT_EVIDENCE_GRACE_HOURS * 3600000) report.gracePeriod++;
    else {
      report.reviewUnlinked++;
      report.pathsForManualReview.push(row.storage_path);
    }
  }
  return Object.freeze({...report,
    pathsForManualReview: Object.freeze(report.pathsForManualReview)});
}

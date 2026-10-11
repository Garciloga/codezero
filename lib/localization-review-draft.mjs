/**
 * DRAFT ONLY. Pure, non-persistent editorial evidence gate for translated content.
 * Not wired to the production locale selector, student progress or certification.
 */
const locales = new Set(['en', 'pt', 'fr']);
const sha256 = /^[a-f0-9]{64}$/i;
export function evaluateTranslationReviewDraft(target, review) {
  if (!review) return {status: 'beta', reasons: ['missing_human_review']};
  const reasons = [];
  if (!locales.has(target.locale) || target.locale !== review.locale || target.contentKey !== review.contentKey) reasons.push('scope_mismatch');
  if (!sha256.test(target.sourceFingerprint) || !sha256.test(target.translationFingerprint)
    || target.sourceFingerprint !== review.sourceFingerprint
    || target.translationFingerprint !== review.translationFingerprint) reasons.push('version_changed');
  if (!review.reviewerId?.trim() || !review.authorId?.trim() || review.reviewerId === review.authorId) reasons.push('independent_reviewer_required');
  if (!review.reviewedAt || Number.isNaN(Date.parse(review.reviewedAt))) reasons.push('timestamp_required');
  if (!review.checks || !['meaning','pedagogy','accessibility','assessmentIntegrity'].every(k => review.checks[k] === true)) reasons.push('review_checks_incomplete');
  if (!Number.isInteger(review.openCriticalFindings) || review.openCriticalFindings !== 0) reasons.push('unresolved_critical_findings');
  return {status: reasons.length ? 'beta' : 'verified_draft', reasons};
}
/** All manifest units must have exactly one current approved record. Empty never passes. */
export function draftTranslationCoverage(targets, reviews) {
  if (!targets.length) return {readyForEditorialRelease: false, missing: ['empty_manifest']};
  const seen = new Set(), missing = [];
  for (const target of targets) {
    const key = target.contentKey + ':' + target.locale;
    if (seen.has(key)) {missing.push('duplicate:' + key); continue;}
    seen.add(key);
    const matching = reviews.filter(r => r.contentKey === target.contentKey && r.locale === target.locale);
    if (matching.length !== 1 || evaluateTranslationReviewDraft(target, matching[0]).status !== 'verified_draft') missing.push(key);
  }
  return {readyForEditorialRelease: missing.length === 0, missing};
}

// Staff-only evidence review observations. Never returns a deletion approval.
export const SUPPORT_REVIEW_OBSERVATIONS = Object.freeze([
  'needs_followup','linked_observed','unlinked_observed','storage_unverified','dismissed'
]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCAN_ID = /^[1-9][0-9]*$/;
const CONTROLS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export function prepareSupportReviewAction(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
      typeof raw.scanId !== 'string' || !SCAN_ID.test(raw.scanId)) {
    throw new TypeError('INVALID_REVIEW_SCAN');
  }
  const scanId = Number(raw.scanId);
  if (!Number.isSafeInteger(scanId) || scanId <= 0) throw new TypeError('INVALID_REVIEW_SCAN');
  if (typeof raw.requestId !== 'string' || !UUID.test(raw.requestId)) {
    throw new TypeError('INVALID_REVIEW_REQUEST_ID');
  }
  if (!SUPPORT_REVIEW_OBSERVATIONS.includes(raw.observation)) {
    throw new TypeError('INVALID_REVIEW_OBSERVATION');
  }
  if (typeof raw.note !== 'string' || CONTROLS.test(raw.note)) {
    throw new TypeError('INVALID_REVIEW_NOTE');
  }
  const note = raw.note.trim();
  if (note.length > 800 || ((raw.observation === 'needs_followup' ||
      raw.observation === 'storage_unverified' || raw.observation === 'dismissed') && note.length < 8)) {
    throw new TypeError('INVALID_REVIEW_NOTE');
  }
  return Object.freeze({scanId, requestId:raw.requestId.toLowerCase(),
    observation:raw.observation, note});
}

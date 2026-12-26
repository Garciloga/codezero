// Support evidence: read-only keyset pagination for the internal journal.
// Opaque to clients except for an admin-only continuation token.
export const SUPPORT_EVIDENCE_PAGE_SIZE = 100;
const MAX_CURSOR_NUMBER = 9007199254740991;

export function parseSupportEvidenceCursor(raw) {
  if (raw === null || raw === undefined || raw === '') {
    return Object.freeze({snapshot: null, after: 0});
  }
  if (typeof raw !== 'string' || raw.length > 33 ||
      !/^[1-9][0-9]*\.(?:0|[1-9][0-9]*)$/.test(raw)) {
    throw new TypeError('INVALID_SUPPORT_CURSOR');
  }
  const [head, tail] = raw.split('.');
  const snapshot = Number(head), after = Number(tail);
  if (!Number.isSafeInteger(snapshot) || snapshot > MAX_CURSOR_NUMBER ||
      !Number.isSafeInteger(after) || after < 0 || after >= snapshot) {
    throw new TypeError('INVALID_SUPPORT_CURSOR');
  }
  return Object.freeze({snapshot, after});
}

/**
 * Accept at most size+1 rows from a server-side ordered scan_id query.
 * Every row is validated; any incomplete or out-of-order batch fails closed.
 * Each page intentionally contains only current references, not proof that
 * a later concurrent transaction did not link an image.
 */
export function planSupportEvidencePage(rows, snapshot, after = 0) {
  if (!Number.isSafeInteger(snapshot) || snapshot < 0 ||
      !Number.isSafeInteger(after) || after < 0 || after > snapshot ||
      !Array.isArray(rows) || rows.length > SUPPORT_EVIDENCE_PAGE_SIZE + 1) {
    throw new TypeError('INVALID_SUPPORT_PAGE');
  }
  let previous = after;
  for (const row of rows) {
    if (!row || !Number.isSafeInteger(row.scan_id) || row.scan_id <= previous ||
        row.scan_id > snapshot) throw new TypeError('INVALID_SUPPORT_PAGE_ROW');
    previous = row.scan_id;
  }
  const page = rows.slice(0, SUPPORT_EVIDENCE_PAGE_SIZE);
  const hasMore = rows.length > SUPPORT_EVIDENCE_PAGE_SIZE;
  return Object.freeze({page: Object.freeze(page), hasMore,
    nextCursor: hasMore ? `${snapshot}.${page[page.length - 1].scan_id}` : null});
}

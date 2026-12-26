// Support-only read-only object metadata inspection. No file download or deletion.
export const MAX_SUPPORT_STORAGE_INSPECTIONS = 10;
export const MAX_SUPPORT_STORAGE_IMAGE_BYTES = 2 * 1024 * 1024;
const EVIDENCE_PATH = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;

/**
 * Checks metadata sequentially, at most ten entries. Object presence here is
 * momentary, not proof of orphanhood and never permission to delete anything.
 * Errors, 404s and malformed metadata are all reported as unverified.
 * Paths and provider diagnostics remain internal and never enter the result.
 */
export async function inspectSupportEvidenceStorage(paths, info) {
  if (!Array.isArray(paths) || paths.length > MAX_SUPPORT_STORAGE_INSPECTIONS ||
      typeof info !== 'function') throw new TypeError('INVALID_STORAGE_INSPECTION');
  const seen = new Set();
  for (const path of paths) {
    if (typeof path !== 'string' || !EVIDENCE_PATH.test(path) || seen.has(path)) {
      throw new TypeError('INVALID_STORAGE_PATH');
    }
    seen.add(path);
  }
  let presentWebp = 0, presentNonconforming = 0, unverified = 0;
  for (const path of paths) {
    try {
      const result = await info(path);
      if (result?.error || !result?.data || typeof result.data !== 'object') {
        unverified++;
      } else if (result.data.contentType === 'image/webp' &&
          Number.isSafeInteger(result.data.size) && result.data.size > 0 &&
          result.data.size <= MAX_SUPPORT_STORAGE_IMAGE_BYTES) {
        presentWebp++;
      } else {
        presentNonconforming++;
      }
    } catch {
      // Includes network failures and expired privilege; never claim missing.
      unverified++;
    }
  }
  return Object.freeze({inspected: paths.length, presentWebp,
    presentNonconforming, unverified, deletionEnabled: false});
}

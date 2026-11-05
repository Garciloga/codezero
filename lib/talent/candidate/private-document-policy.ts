/**
 * A private candidate file is owned by one organization and one verified account.
 * This is a defense-in-depth check in addition to Postgres and Storage RLS.
 * Do not accept caller-supplied bucket names, signed URLs or arbitrary paths.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isOwnedCandidateDocumentPath(
  path: unknown,
  organizationId: string,
  userId: string,
): path is string {
  if (typeof path !== "string" || !UUID.test(organizationId) || !UUID.test(userId)) {
    return false;
  }
  const segments = path.split("/");
  if (segments.length !== 3 || segments[0] !== organizationId || segments[1] !== userId) {
    return false;
  }
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.pdf$/i.test(segments[2]);
}

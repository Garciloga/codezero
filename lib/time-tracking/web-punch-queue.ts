export const MAX_PUNCH_BATCH = 50;

/** Remove only terminal acknowledgements of entries that were part of this request. */
export function reconcilePunchQueue<T extends { clientPunchId: string }>(
  current: T[], sent: T[], results: unknown,
) {
  const submitted = new Set(sent.map(punch => punch.clientPunchId));
  const acknowledged = new Map<string, { status: string; presence?: string }>();
  if (Array.isArray(results)) {
    for (const item of results) {
      if (item && submitted.has(item.clientPunchId) &&
        ["ACCEPTED", "REJECTED", "DUPLICATE"].includes(item.status)) {
        acknowledged.set(item.clientPunchId, item);
      }
    }
  }
  const remaining = current.filter(punch => !acknowledged.has(punch.clientPunchId));
  return {
    remaining,
    missing: submitted.size - acknowledged.size,
    rejected: [...acknowledged.values()].filter(item => item.status === "REJECTED").length,
    provisional: [...acknowledged.values()].filter(item => item.presence === "PROVISIONAL").length,
  };
}

/**
 * Guard async reads against authorization changes occurring while the loader awaits.
 * This is defense in depth, not a substitute for row-level security or an
 * authorization check within a consistent database snapshot.
 */
export async function readWithFreshAuthorization<T>(
  authorizeBefore: () => Promise<void>,
  load: () => Promise<T>,
  authorizeAfter: (result: T) => Promise<void>,
): Promise<T> {
  await authorizeBefore();
  const result = await load();
  await authorizeAfter(result);
  return result;
}

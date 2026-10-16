/** Rate limit password changes per verified account. Never fall back to allow. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMIT = 5;
const WINDOW_SECONDS = 900;

export async function authorizePasswordChangeAttempt(auth, consume) {
  try {
    const { data, error } = await auth.getUser();
    const user = data?.user;
    if (error || !user || !UUID.test(user.id ?? '') ||
        !user.email || !user.email_confirmed_at || user.is_anonymous === true) {
      return {status: 401};
    }
    // The bucket is derived exclusively from the authenticated Supabase ID.
    const gate = await consume(`identity-password-change:${user.id}`, LIMIT, WINDOW_SECONDS);
    if (!gate || typeof gate.allowed !== 'boolean') return {status: 503};
    if (!gate.allowed) {
      const retry = Number(gate.retry_after_seconds);
      return {status: 429, retryAfter: Number.isFinite(retry) && retry >= 1
        ? Math.min(3600, Math.ceil(retry)) : 60};
    }
    return {status: 200};
  } catch { return {status: 503}; }
}

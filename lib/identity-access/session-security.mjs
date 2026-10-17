/** Origin enforcement for credentialed session mutations; never trust forwarded-host. */
export function isSameOriginMutation(request) {
  try {
    const origin = request.headers.get('origin');
    if (!origin) return false;
    const url = new URL(request.url);
    if (origin !== url.origin) return false;
    if (url.protocol === 'https:') return true;
    // Only literal loopback addresses and the localhost name may use insecure HTTP.
    return url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch { return false; }
}

export async function revokeAllSessions(client) {
  try {
    const {data, error: userError} = await client.auth.getUser();
    if (userError || !data?.user) return 401;
    const {error} = await client.auth.signOut({scope: 'global'});
    return error ? 503 : 204;
  } catch { return 503; }
}

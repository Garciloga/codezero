/** Origin enforcement for credentialed session mutations; never trust forwarded-host. */
export function isSameOriginMutation(request) {
  try {
    const origin = request.headers.get('origin');
    const url = new URL(request.url);
    return Boolean(origin && url.protocol === 'https:' && origin === url.origin) ||
      Boolean(origin && url.hostname === 'localhost' && url.protocol === 'http:' && origin === url.origin);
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

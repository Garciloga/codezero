/** Only a successful code exchange for the same verified identity may confirm signup. */
export async function confirmSignup(requestUrl, createClient) {
  let code;
  try {
    const url = new URL(requestUrl);
    const query = url.searchParams;
    if (query.has('error') || query.has('error_code') || query.has('error_description') ||
        query.getAll('code').length !== 1 || query.has('token_hash') ||
        query.has('access_token') || query.has('refresh_token')) return 'invalid';
    code = query.get('code');
    if (!code || code.length > 2048) return 'invalid';
  } catch { return 'invalid'; }
  try {
    const client = await createClient();
    const exchanged = await client.auth.exchangeCodeForSession(code);
    const exchangeUser = exchanged.data?.user;
    const session = exchanged.data?.session;
    if (exchanged.error || !exchangeUser?.id || !session?.user?.id ||
        exchangeUser.id !== session.user.id || !exchangeUser.email_confirmed_at) return 'invalid';
    const current = await client.auth.getUser();
    if (current.error || !current.data?.user?.id ||
        current.data.user.id !== exchangeUser.id ||
        !current.data.user.email_confirmed_at) return 'invalid';
    return 'verified';
  } catch { return 'unavailable'; }
}

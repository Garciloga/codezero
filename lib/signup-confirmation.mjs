export async function confirmSignup(requestUrl, createClient) {
  const query = new URL(requestUrl).searchParams;
  const code = query.get('code');
  if (query.has('error') || query.getAll('code').length !== 1 || !code || code.length > 2048) return 'invalid';
  try {
    const client = await createClient();
    const result = await client.auth.exchangeCodeForSession(code);
    if (result.error || !result.data?.session) return 'invalid';
    const current = await client.auth.getUser();
    if (current.error || !current.data?.user?.email_confirmed_at) return 'invalid';
    return 'verified';
  } catch { return 'unavailable'; }
}

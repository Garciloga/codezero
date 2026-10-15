function confirmationError(error) {
  const temporary = error?.name === 'AuthRetryableFetchError' ||
    ['over_request_rate_limit', 'over_email_send_rate_limit', 'unexpected_failure', 'request_timeout'].includes(error?.code) ||
    error?.status === 429 || error?.status >= 500;
  return temporary ? 'unavailable' : 'invalid';
}

export async function confirmSignup(requestUrl, createClient) {
  let query;
  try { query = new URL(requestUrl).searchParams; } catch { return 'invalid'; }
  const code = query.get('code');
  if (['error', 'error_code', 'error_description'].some(key => query.has(key)) ||
      query.getAll('code').length !== 1 || !code || code.length > 2048 || /\s|[\x00-\x1f\x7f]/.test(code)) return 'invalid';
  try {
    const client = await createClient();
    const result = await client.auth.exchangeCodeForSession(code);
    if (result.error) return confirmationError(result.error);
    const exchangedUser = result.data?.session?.user?.id;
    if (!exchangedUser) return 'invalid';
    const current = await client.auth.getUser();
    if (current.error) return confirmationError(current.error);
    const user = current.data?.user;
    if (!user?.email_confirmed_at || user.id !== exchangedUser) return 'invalid';
    return 'verified';
  } catch { return 'unavailable'; }
}

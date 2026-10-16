/** Redirect away from the OAuth/PKCE code URL; never reflect credentials in Location. */
export function signupCallbackResponse(requestUrl, state, canonicalAppUrl) {
  const headers = {
    'Cache-Control': 'private, no-store, max-age=0',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'Vary': 'Cookie',
  };
  try {
    const base = new URL(canonicalAppUrl || requestUrl);
    if (!['https:', 'http:'].includes(base.protocol) ||
        (base.protocol === 'http:' && !['localhost','127.0.0.1','[::1]'].includes(base.hostname)) ||
        base.username || base.password || (canonicalAppUrl && (base.search || base.hash))) {
      return new Response(null, {status:503, headers});
    }
    const destination = new URL('/login', base.origin);
    if (state === 'invalid') destination.searchParams.set('confirmacion','invalida');
    else if (state !== 'verified') destination.searchParams.set('confirmacion','no_disponible');
    return new Response(null, {status:303, headers: {...headers, Location: destination.toString()}});
  } catch { return new Response(null, {status:503, headers}); }
}

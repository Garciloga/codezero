/**
 * Redirect away from the OAuth/PKCE code URL without propagating its credentials.
 * Only the explicitly configured application URL is an authority in production.
 * Requests on a localhost development server can use their own origin when the
 * application URL is not configured. Never trust an arbitrary request Host.
 */
export function signupCallbackResponse(requestUrl, state, canonicalAppUrl) {
  const headers = {
    'Cache-Control': 'private, no-store, max-age=0',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'Vary': 'Cookie',
  };
  const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
  try {
    const configured = typeof canonicalAppUrl === 'string' && canonicalAppUrl.trim().length > 0;
    if (canonicalAppUrl != null && !configured) return new Response(null, {status: 503, headers});
    const base = new URL(configured ? canonicalAppUrl : requestUrl);
    const local = LOCAL_HOSTS.has(base.hostname);
    if ((base.protocol !== 'https:' && !(base.protocol === 'http:' && local)) ||
        base.username || base.password ||
        (configured && (base.search || base.hash || base.pathname !== '/')) ||
        (!configured && !local)) {
      return new Response(null, {status: 503, headers});
    }
    const destination = new URL('/login', base.origin);
    if (state === 'invalid') destination.searchParams.set('confirmacion', 'invalida');
    else if (state !== 'verified') destination.searchParams.set('confirmacion', 'no_disponible');
    return new Response(null, {status: 303, headers: {...headers, Location: destination.toString()}});
  } catch {
    return new Response(null, {status: 503, headers});
  }
}

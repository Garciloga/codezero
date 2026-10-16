import {signupCallbackResponse} from './signup-callback-response.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A fixed internal destination derived from the same canonical origin policy as signup. */
export function invitationCallbackResponse(requestUrl, invitationId, verified, canonicalAppUrl) {
  const authorizedOrigin = signupCallbackResponse(requestUrl, 'verified', canonicalAppUrl);
  if (authorizedOrigin.status !== 303) return authorizedOrigin;
  try {
    const url = new URL(authorizedOrigin.headers.get('Location'));
    url.pathname = verified && typeof invitationId === 'string' && UUID.test(invitationId)
      ? '/teams/join' : '/teams';
    url.search = '';
    url.hash = '';
    if (url.pathname === '/teams/join') url.searchParams.set('id', invitationId);
    else url.searchParams.set('result', 'invite_failed');
    const headers = new Headers(authorizedOrigin.headers);
    headers.set('Location', url.toString());
    return new Response(null, {status:303,headers});
  } catch {
    return new Response(null, {status:503,headers:{
      'Cache-Control':'private, no-store', 'Referrer-Policy':'no-referrer', 'Vary':'Cookie'
    }});
  }
}

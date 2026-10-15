export async function refreshSession(request, nextResponse, createClient, url, publicKey) {
  const headers = new Headers(request.headers);
  headers.set('x-garciloga-path', request.nextUrl.pathname);
  const pendingCookies = new Map();
  const pendingHeaders = new Headers();
  let response = nextResponse({ request: { headers } });
  const client = createClient(url, publicKey, {
    cookies: {
      getAll() { return request.cookies.getAll(); },
      setAll(cookies, authHeaders = {}) {
        cookies.forEach(cookie => {
          request.cookies.set(cookie.name, cookie.value);
          pendingCookies.set(cookie.name, cookie);
        });
        headers.set('cookie', request.cookies.toString());
        response = nextResponse({ request: { headers } });
        pendingCookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(authHeaders).forEach(([key, value]) => pendingHeaders.set(key, value));
        pendingHeaders.forEach((value, key) => response.headers.set(key, value));
      },
    },
  });
  await client.auth.getUser();
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  return response;
}

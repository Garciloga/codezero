import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/** Refresh in a writable context before Server Components consume the cookies. */
export async function refreshSession(request: NextRequest, headers: Headers) {
  let response = NextResponse.next({ request: { headers } });
  const path=headers.get('x-garciloga-path')??'';
  // The outer proxy still enforces canonical routing and support read-only mode.
  // API endpoints always retain session refresh, even if their names end in an image extension.
  if(!path.startsWith('/api/')&&/\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$/i.test(path))return response;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !request.cookies.getAll().some(({ name }) => /^sb-.+-auth-token(?:\.\d+)?$/.test(name))) return response;

  // Never cache a response carrying an identity or rotated credentials.
  const privateResponse = () => {
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
  };
  privateResponse();
  // One budget includes Auth refresh retries as well as JWKS retrieval.
  const deadline = AbortSignal.timeout(8000);
  const client = createServerClient(url, key, {
    global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline }) },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        if(deadline.aborted)return;
        // Update both the downstream request and the outgoing browser response.
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        headers.set('cookie', request.cookies.toString());
        const previous = response.cookies.getAll();
        response = NextResponse.next({ request: { headers } });
        previous.forEach(cookie => response.cookies.set(cookie));
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        privateResponse();
      },
    },
  });
  try {
    // Verify the signature using cached public keys; page/API authorization still
    // checks the current user with getUser and the active database profile.
    const verification = client.auth.getClaims();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const result = await Promise.race([
      verification,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('SESSION_REFRESH_TIMEOUT')), 8000); }),
    ]).finally(() => clearTimeout(timer));
    if (result.error && ((result.error.status ?? 0) >= 500 || result.error.name === 'AuthRetryableFetchError')) throw result.error;
  } catch {
    // Preserve the cookies on transient failures; never invent an authenticated user.
    return new NextResponse('La verificación de sesión tardó demasiado. Vuelve a cargar la página en unos segundos.', { status: 503, headers: { 'Content-Type':'text/plain; charset=utf-8','Cache-Control': 'private, no-store', 'Retry-After': '5' } });
  }
  return response;
}

import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/** Refresh in a writable context before Server Components consume the cookies. */
export async function refreshSession(request: NextRequest, headers: Headers) {
  let response = NextResponse.next({ request: { headers } });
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
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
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
    // Revalidate with Auth; getSession alone does not authenticate a cookie.
    await client.auth.getUser();
  } catch {
    // Preserve the cookies on transient failures; never invent an authenticated user.
    return new NextResponse(null, { status: 503, headers: { 'Cache-Control': 'private, no-store', 'Retry-After': '5' } });
  }
  return response;
}
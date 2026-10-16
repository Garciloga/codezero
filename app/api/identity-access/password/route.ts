import { createClient } from '@supabase/supabase-js';
import { createServerSupabase } from '../../../../lib/supabase-server';
import { consumeRateLimit } from '../../../../lib/rate-limit';
import { authorizePasswordChangeAttempt } from '../../../../lib/identity-access/password-change-throttle.mjs';
import { isSameOriginMutation } from '../../../../lib/identity-access/session-security.mjs';
import {
  changeAuthenticatedPassword,
  readSmallPasswordChangeJson,
  verifyCurrentPasswordWithIsolatedClient,
} from '../../../../lib/identity-access/password-change.mjs';

const headers = { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie' };

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return new Response(null, {status: 403, headers});
  const parsed = await readSmallPasswordChangeJson(request);
  if (parsed.status !== 200 || !parsed.currentPassword || !parsed.newPassword) {
    return new Response(null, {status: parsed.status === 200 ? 400 : parsed.status, headers});
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) return new Response(null, {status: 503, headers});
  try {
    const serverClient = await createServerSupabase();
    const throttle = await authorizePasswordChangeAttempt(serverClient.auth, consumeRateLimit);
    if (throttle.status !== 200) {
      const responseHeaders = throttle.status === 429 && throttle.retryAfter
        ? {...headers, 'Retry-After': String(throttle.retryAfter)} : headers;
      return new Response(null, {status: throttle.status, headers: responseHeaders});
    }
    const status = await changeAuthenticatedPassword(serverClient.auth, (email: string, oldPassword: string) =>
      verifyCurrentPasswordWithIsolatedClient(() => createClient(url, publishableKey, {
        auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
      }), email, oldPassword), parsed.currentPassword, parsed.newPassword);
    return new Response(null, {status, headers});
  } catch { return new Response(null, {status: 503, headers}); }
}

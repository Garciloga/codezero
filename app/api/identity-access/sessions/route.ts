import { createServerSupabase } from '../../../../lib/supabase-server';
import { isSameOriginMutation, revokeAllSessions } from '../../../../lib/identity-access/session-security.mjs';

const headers = {'Cache-Control': 'private, no-store', 'Vary': 'Cookie'};

export async function GET() {
  try {
    const supabase = await createServerSupabase();
    const {data: {user}, error} = await supabase.auth.getUser();
    if (error || !user) return new Response(null, {status: 401, headers});
    return Response.json({authenticated: true}, {status: 200, headers});
  } catch { return new Response(null, {status: 503, headers}); }
}

// Explicit authenticated POST only. Supabase global signOut revokes refresh
// sessions, but existing access tokens can remain valid until expiry.
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return new Response(null, {status: 403, headers});
  try {
    const supabase = await createServerSupabase();
    const status = await revokeAllSessions(supabase);
    return new Response(null, {status, headers});
  } catch { return new Response(null, {status: 503, headers}); }
}

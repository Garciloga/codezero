import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase-server';
import { isSameOriginMutation, revokeAllSessions } from '../../../../lib/identity-access/session-security.mjs';
import { ORGANIZATION_CONTEXT_COOKIE } from '../../../../lib/identity-access/organization-selection.mjs';

const headers = {'Cache-Control': 'private, no-store', 'Vary': 'Cookie'};

export async function GET() {
  try {
    const supabase = await createServerSupabase();
    const {data: {user}, error} = await supabase.auth.getUser();
    if (error || !user) return new Response(null, {status: 401, headers});
    return Response.json({authenticated: true}, {status: 200, headers});
  } catch { return new Response(null, {status: 503, headers}); }
}

// Global sign-out invalidates refresh sessions, not already-issued access JWTs.
// Delete the context preference only when Supabase confirms successful sign-out.
export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return new Response(null, {status: 403, headers});
  try {
    const supabase = await createServerSupabase();
    const status = await revokeAllSessions(supabase);
    if (status !== 204) return new Response(null, {status, headers});
    const response = new NextResponse(null, {status: 204, headers});
    response.cookies.delete(ORGANIZATION_CONTEXT_COOKIE);
    return response;
  } catch { return new Response(null, {status: 503, headers}); }
}

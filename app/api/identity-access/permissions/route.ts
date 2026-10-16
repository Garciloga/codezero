import { createServerSupabase } from '../../../../lib/supabase-server';
import { workspaceEnabled } from '../../../../lib/workspace-sandbox';
import { readOrganizationPermissions, validOrganizationId } from '../../../../lib/identity-access/permission-policy.mjs';

const headers = {'Cache-Control': 'private, no-store', 'Vary': 'Cookie'};

/** Scoped permissions are hints for UI. PostgreSQL RLS remains authoritative. */
export async function GET(request: Request) {
  if (!workspaceEnabled()) return new Response(null, {status: 404, headers});
  let organizationId: string | null;
  try {
    const values = new URL(request.url).searchParams.getAll('organization_id');
    if (values.length !== 1) return new Response(null, {status: 400, headers});
    organizationId = values[0];
  } catch { return new Response(null, {status: 400, headers}); }
  if (!validOrganizationId(organizationId)) return new Response(null, {status: 400, headers});
  try {
    const client = await createServerSupabase();
    const {data, error} = await client.auth.getUser();
    const user = data?.user;
    if (error || !user || !user.email_confirmed_at || user.is_anonymous === true)
      return new Response(null, {status: 401, headers});
    const result = await readOrganizationPermissions(client, user.id, organizationId);
    if (result.status !== 200) return new Response(null, {status: result.status, headers});
    return Response.json(result.body, {status: 200, headers});
  } catch { return new Response(null, {status: 503, headers}); }
}

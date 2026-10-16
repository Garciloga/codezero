import { createServerSupabase } from '../../../../lib/supabase-server';
import { workspaceEnabled } from '../../../../lib/workspace-sandbox';
import { readOrganizationPermissions, validOrganizationId } from '../../../../lib/identity-access/permission-policy.mjs';

export async function GET(request: Request) {
  const headers = {'Cache-Control': 'private, no-store', 'Vary': 'Cookie'};
  if (!workspaceEnabled()) return new Response(null, {status: 404, headers});
  let organizationId: string | null;
  try { organizationId = new URL(request.url).searchParams.get('organization_id'); }
  catch { return new Response(null, {status: 400, headers}); }
  if (!validOrganizationId(organizationId)) return new Response(null, {status: 400, headers});
  try {
    const client = await createServerSupabase();
    const {data: {user}, error} = await client.auth.getUser();
    if (error || !user) return new Response(null, {status: 401, headers});
    const result = await readOrganizationPermissions(client, user.id, organizationId);
    if (result.status !== 200) return new Response(null, {status: result.status, headers});
    return Response.json(result.body, {status: 200, headers});
  } catch { return new Response(null, {status: 503, headers}); }
}

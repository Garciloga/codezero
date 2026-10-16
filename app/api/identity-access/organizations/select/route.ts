import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../lib/supabase-server';
import { workspaceEnabled } from '../../../../../lib/workspace-sandbox';
import { boundedForm } from '../../../../../lib/bounded-form';
import { isSameOriginMutation } from '../../../../../lib/identity-access/session-security.mjs';
import { authorizeOrganizationSelection, ORGANIZATION_CONTEXT_COOKIE }
  from '../../../../../lib/identity-access/organization-selection.mjs';

const headers = { 'Cache-Control':'private, no-store', 'Vary':'Cookie' };

/** Changes preference only. Actual authorization always comes from Supabase RLS. */
export async function POST(request: Request) {
  if (!workspaceEnabled()) return new Response(null, {status:404,headers});
  if (!isSameOriginMutation(request)) return new Response(null, {status:403,headers});
  try {
    const client = await createServerSupabase();
    const {data,error} = await client.auth.getUser();
    const user = data?.user;
    if (error || !user || !user.email_confirmed_at || user.is_anonymous === true) return new Response(null,{status:401,headers});
    let form: FormData;
    try { form = await boundedForm(request,2048); }
    catch { return new Response(null,{status:400,headers}); }
    const values = form.getAll('organization_id');
    if (values.length !== 1 || typeof values[0] !== 'string') return new Response(null,{status:400,headers});
    const decision = await authorizeOrganizationSelection(client, user.id, values[0]);
    if (decision.status !== 204) return new Response(null,{status:decision.status,headers});
    // Browser-relative navigation prevents reflecting an untrusted request Host.
    const response = new NextResponse(null,{status:303,headers:{...headers,
      Location:'/identity-access/organizations?seleccionada=1'}});
    response.cookies.set(ORGANIZATION_CONTEXT_COOKIE, values[0], {
      httpOnly:true, secure:new URL(request.url).protocol === 'https:',
      sameSite:'lax', path:'/', maxAge:60*60*24*30,
    });
    return response;
  } catch { return new Response(null,{status:503,headers}); }
}

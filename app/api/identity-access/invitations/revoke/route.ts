import { NextResponse } from 'next/server';
import {createServerSupabase} from '../../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {workspaceEnabled} from '../../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../lib/bounded-form';
import {isSameOriginMutation} from '../../../../../lib/identity-access/session-security.mjs';
import {revokePendingInvitation} from '../../../../../lib/identity-access/invitation-admin.mjs';

const headers = {'Cache-Control':'private, no-store','Vary':'Cookie'};

export async function POST(request: Request) {
  if (!workspaceEnabled()) return new Response(null,{status:404,headers});
  if (!isSameOriginMutation(request)) return new Response(null,{status:403,headers});
  try {
    const client = await createServerSupabase();
    const {data:{user},error} = await client.auth.getUser();
    if (error || !user || !user.email_confirmed_at || user.is_anonymous === true)
      return new Response(null,{status:401,headers});
    const rate = await consumeRateLimit(`identity-invitation-revoke:${user.id}`,10,600);
    if (!rate || typeof rate.allowed !== 'boolean') return new Response(null,{status:503,headers});
    if (!rate.allowed) return new Response(null,{status:429,headers:{...headers,
      'Retry-After':String(Math.max(1,Math.min(3600,Math.ceil(Number(rate.retry_after_seconds)||60))))}});
    let form: FormData;
    try {form = await boundedForm(request,2048);} catch {return new Response(null,{status:400,headers});}
    if (form.getAll('organization_id').length !== 1 || form.getAll('invitation_id').length !== 1 ||
        typeof form.get('organization_id') !== 'string' || typeof form.get('invitation_id') !== 'string')
      return new Response(null,{status:400,headers});
    const organizationId = form.get('organization_id') as string;
    const invitationId = form.get('invitation_id') as string;
    const result = await revokePendingInvitation(client,user.id,organizationId,invitationId,args=>
      createAdminSupabase().rpc('revoke_company_invitation',args));
    if (result.status !== 204) return new Response(null,{status:result.status,headers});
    const destination = new URL('/identity-access/organizations/'+organizationId+'/invitations?revocada=1',request.url);
    const response = NextResponse.redirect(destination,303);
    response.headers.set('Cache-Control','private, no-store');
    response.headers.set('Vary','Cookie');
    return response;
  } catch {return new Response(null,{status:503,headers});}
}

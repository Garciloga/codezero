import { createServerSupabase } from '../../../../../lib/supabase-server';
import { createAdminSupabase } from '../../../../../lib/admin';
import { workspaceEnabled } from '../../../../../lib/workspace-sandbox';
import { isSameOriginMutation } from '../../../../../lib/identity-access/session-security.mjs';
import { consumeRateLimit } from '../../../../../lib/rate-limit';
import { boundedForm } from '../../../../../lib/bounded-form';
import { applyMembershipChange, MEMBERSHIP_MUTATION_BUCKET }
  from '../../../../../lib/identity-access/membership-update.mjs';

const headers = {'Cache-Control':'private, no-store','Vary':'Cookie'};

export async function POST(request: Request) {
  if (!workspaceEnabled()) return new Response(null,{status:404,headers});
  if (!isSameOriginMutation(request)) return new Response(null,{status:403,headers});
  try {
    const client = await createServerSupabase();
    const {data,error} = await client.auth.getUser();
    const user = data?.user;
    // Privileged role changes require a confirmed, non-anonymous identity.
    // Authorization reads and the atomic RPC perform further tenant checks.
    if (error || !user || !user.email_confirmed_at || user.is_anonymous === true)
      return new Response(null,{status:401,headers});
    // Throttle before parsing or processing privilege changes, using a verified account ID.
    const gate = await consumeRateLimit(`${MEMBERSHIP_MUTATION_BUCKET}:${user.id}`,10,600);
    if (!gate || typeof gate.allowed !== 'boolean') return new Response(null,{status:503,headers});
    if (!gate.allowed) return new Response(null,{status:429,headers:{...headers,'Retry-After':String(Math.max(1,Math.min(3600,Math.ceil(Number(gate.retry_after_seconds)||60))))}});
    let form: FormData;
    try {form = await boundedForm(request,2048);}
    catch {return new Response(null,{status:400,headers});}
    const required = ['organization_id','target_user_id','role','active'];
    if (required.some(key=>form.getAll(key).length !== 1) || form.getAll('reports_to').length > 1)
      return new Response(null,{status:400,headers});
    const active = form.get('active');
    if (active !== '1' && active !== '0') return new Response(null,{status:400,headers});
    const string = (key:string) => typeof form.get(key) === 'string' ? form.get(key) as string : null;
    const raw = {organizationId:string('organization_id'),targetUserId:string('target_user_id'),
      role:string('role'),active:active==='1',reportsTo:string('reports_to')||null};
    // The service role is never used for actor verification or authorization reads.
    const result = await applyMembershipChange(client,user.id,raw,args=>
      createAdminSupabase().rpc('update_workspace_member',args));
    return new Response(null,{status:result.status,headers});
  } catch {return new Response(null,{status:503,headers});}
}

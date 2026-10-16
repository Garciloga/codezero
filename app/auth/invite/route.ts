import { createServerSupabase } from '../../../lib/supabase-server';
import { workspaceSandboxEnabled, isUuid } from '../../../lib/workspace-sandbox';
import { invitationCallbackResponse } from '../../../lib/identity-access/invitation-callback-response.mjs';

const headers = {'Cache-Control':'private, no-store', 'Referrer-Policy':'no-referrer'};

/** Consume a one-time invite token only if a safe post-verification redirect exists. */
export async function GET(req: Request) {
  if (!workspaceSandboxEnabled()) return new Response(null,{status:404,headers});
  let invitationId: string | null;
  let tokenHash: string | null;
  try {
    const params = new URL(req.url).searchParams;
    if (params.getAll('invitation_id').length !== 1 || params.getAll('token_hash').length !== 1 ||
        ['code','access_token','refresh_token','error','error_code','error_description']
          .some(key => params.has(key))) return new Response(null,{status:400,headers});
    invitationId = params.get('invitation_id');
    tokenHash = params.get('token_hash');
  } catch {return new Response(null,{status:400,headers});}
  if (!isUuid(invitationId) || !tokenHash || !/^[a-zA-Z0-9._-]{1,300}$/.test(tokenHash))
    return new Response(null,{status:400,headers});
  const canonicalAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  const preflight = invitationCallbackResponse(req.url,invitationId,false,canonicalAppUrl);
  if (preflight.status !== 303) return preflight;
  try {
    const supabase = await createServerSupabase();
    const {error} = await supabase.auth.verifyOtp({token_hash:tokenHash,type:'invite'});
    return invitationCallbackResponse(req.url,invitationId,!error,canonicalAppUrl);
  } catch {
    return invitationCallbackResponse(req.url,invitationId,false,canonicalAppUrl);
  }
}

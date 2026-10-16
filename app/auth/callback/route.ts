import { createServerSupabase } from '../../../lib/supabase-server';
import { confirmSignup } from '../../../lib/signup-confirmation.mjs';
import { signupCallbackResponse } from '../../../lib/identity-access/signup-callback-response.mjs';

/** Exchange the one-use PKCE code, then leave the token-bearing URL immediately. */
export async function GET(request: Request) {
  const state = await confirmSignup(request.url, createServerSupabase);
  return signupCallbackResponse(request.url, state, process.env.NEXT_PUBLIC_APP_URL);
}

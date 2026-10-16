/** Identity-only logic. No credentials are logged, persisted or echoed to callers. */
const MAX_PASSWORD_LENGTH = 256;
const MIN_PASSWORD_LENGTH = 12;

export function validPasswordChange(currentPassword, nextPassword) {
  return typeof currentPassword === 'string' && currentPassword.length > 0 &&
    currentPassword.length <= MAX_PASSWORD_LENGTH &&
    typeof nextPassword === 'string' && nextPassword.length >= MIN_PASSWORD_LENGTH &&
    nextPassword.length <= MAX_PASSWORD_LENGTH && currentPassword !== nextPassword;
}

/** A temporary session verifies the CURRENT password and is always closed locally.
 * Never call signInWithPassword on the user's SSR cookie client: it would swap sessions.
 */
export async function verifyCurrentPasswordWithIsolatedClient(createClient, email, password) {
  let client;
  let attemptedSignIn = false;
  let verifiedId = null;
  let signedOut = false;
  try {
    client = await createClient();
    attemptedSignIn = true;
    const signedIn = await client.auth.signInWithPassword({email, password});
    if (!signedIn.error && signedIn.data?.user?.id && signedIn.data?.session) {
      const checked = await client.auth.getUser();
      if (!checked.error && checked.data?.user?.id === signedIn.data.user.id) {
        verifiedId = signedIn.data.user.id;
      }
    }
  } catch { /* fail closed */ }
  finally {
    if (attemptedSignIn && client?.auth) {
      try { const result = await client.auth.signOut({scope:'local'}); signedOut = !result.error; }
      catch { signedOut = false; }
    }
  }
  return signedOut ? verifiedId : null;
}

/** Require confirmed identity + the old secret; reject cross-account or changed sessions. */
export async function changeAuthenticatedPassword(auth, verifyOldPassword, currentPassword, nextPassword) {
  if (!validPasswordChange(currentPassword, nextPassword)) return 400;
  try {
    const first = await auth.getUser();
    const user = first.data?.user;
    if (first.error || !user?.id || !user.email || !user.email_confirmed_at || user.is_anonymous === true) return 401;
    const email = user.email;
    const verifiedId = await verifyOldPassword(email, currentPassword);
    if (verifiedId !== user.id) return 403;
    const again = await auth.getUser();
    if (again.error || again.data?.user?.id !== user.id || again.data.user.email !== email ||
      !again.data.user.email_confirmed_at) return 401;
    const result = await auth.updateUser({password:nextPassword, current_password:currentPassword});
    if (result.error || result.data?.user?.id !== user.id) return 422;
    return 204;
  } catch { return 503; }
}

export async function readSmallPasswordChangeJson(request, maxBytes = 4096) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return {status:415};
  const declared = request.headers.get('content-length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) return {status:413};
  try {
    if (!request.body) return {status:400};
    const reader = request.body.getReader();
    let size = 0;
    const chunks = [];
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > maxBytes) { await reader.cancel(); return {status:413}; }
      chunks.push(next.value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const data = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {status:400};
    if (typeof data.currentPassword !== 'string' || typeof data.newPassword !== 'string') return {status:400};
    return {status:200, currentPassword:data.currentPassword, newPassword:data.newPassword};
  } catch { return {status:400}; }
}

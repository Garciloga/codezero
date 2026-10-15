import { recoveryLocationWithoutSecrets } from './recovery-location.ts';
import type { VerifiedRecovery } from './account-recovery-guard.ts';
type RecoverySession = { user: { id: string }; access_token: string };
export type RecoveryLinkState = { status: 'ready'; proof: VerifiedRecovery } | { status: 'invalid'; proof: null };
type RecoveryLinkAuth = {
  onAuthStateChange(callback: (event: string, session: RecoverySession | null) => void): { data: { subscription: { unsubscribe(): void } } };
  getSession(): Promise<unknown>;
  verifyOtp(params: {token_hash: string; type: 'recovery'}): Promise<{data: {user: {id: string} | null; session: RecoverySession | null}; error: unknown}>;
  getUser(): Promise<{data: {user: {id: string} | null}; error: unknown}>;
};

/** Only the SDK recovery event or an explicitly verified recovery OTP is proof.
 * getSession waits for the browser SDK's initial PKCE exchange; never repeat it.
 */
export function observeRecoveryLink(auth: RecoveryLinkAuth, location: {pathname: string; search: string; hash: string}, replaceUrl: (url: string) => void, changed: (state: RecoveryLinkState) => void) {
  let active = true, blocked = false;
  let proof: VerifiedRecovery | null = null;
  const invalid = () => { proof = null; if (active) changed({status:'invalid',proof:null}); };
  const ready = (session: RecoverySession | null) => {
    if (!active || blocked || !session?.user.id || !session.access_token) return;
    proof = {userId:session.user.id,accessToken:session.access_token};
    changed({status:'ready',proof});
  };
  const {data:{subscription}} = auth.onAuthStateChange((event,session) => {
    if (!active || blocked) return;
    if (event === 'PASSWORD_RECOVERY') ready(session);
    else if (event === 'SIGNED_OUT' || (proof && (!session || session.user.id !== proof.userId || session.access_token !== proof.accessToken))) invalid();
  });
  const settled = (async () => {
    const query = new URLSearchParams(location.search), hash = new URLSearchParams(location.hash.replace(/^#/,''));
    const clean = () => { if (active) replaceUrl(recoveryLocationWithoutSecrets(location.pathname,location.search,location.hash)); };
    const values = (key: string) => [...query.getAll(key),...hash.getAll(key)];
    const hasError = ['error','error_code','error_description'].some(key => query.has(key) || hash.has(key));
    const ambiguous = ['code','token_hash','type'].some(key => values(key).length > 1) || (values('code').length && values('token_hash').length);
    if (hasError || ambiguous) { blocked = true; invalid(); clean(); return; }
    try {
      await auth.getSession();
      if (!active) return;
      const token = values('token_hash')[0];
      if (token) {
        if (values('type')[0] !== 'recovery') { blocked = true; invalid(); return; }
        const result = await auth.verifyOtp({token_hash:token,type:'recovery'});
        if (!active) return;
        if (result.error || !result.data.user || result.data.session?.user.id !== result.data.user.id) { blocked = true; invalid(); return; }
        const identity = await auth.getUser();
        if (!active) return;
        if (identity.error || identity.data.user?.id !== result.data.user.id) { blocked = true; invalid(); return; }
        ready(result.data.session);
      } else if (!proof) invalid();
    } catch { if (!proof) invalid(); }
    finally { clean(); }
  })();
  return { settled, dispose() { active = false; subscription.unsubscribe(); } };
}

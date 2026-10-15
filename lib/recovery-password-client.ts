import {createClient} from '@supabase/supabase-js';
import {validNewAccountPassword} from './account-password-policy.ts';
import type {FrozenPasswordUpdater} from './account-recovery-guard.ts';

/** An operation-scoped client has no shared storage, listeners, URL detection or
 * background refresh. Never sign it out: that would revoke the real session.
 * The caller supplies only the public project URL/key, never a service key.
 */
export function recoveryPasswordUpdater(url:string,publishableKey:string):FrozenPasswordUpdater {
  return async (snapshot,password) => {
    if (!validNewAccountPassword(password)) return 'invalid-password';
    if (!snapshot.userId || !snapshot.accessToken || !snapshot.refreshToken ||
      !Number.isFinite(snapshot.expiresAt) || snapshot.expiresAt*1000<=Date.now()) return 'invalid-session';
    try {
      const isolated=createClient(url,publishableKey,{
        auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
      });
      const established=await isolated.auth.setSession({access_token:snapshot.accessToken,refresh_token:snapshot.refreshToken});
      if (established.error || established.data.user?.id!==snapshot.userId) return 'invalid-session';
      const verified=await isolated.auth.getUser();
      if (verified.error || verified.data.user?.id!==snapshot.userId) return 'invalid-session';
      const updated=await isolated.auth.updateUser({password});
      return updated.error || updated.data.user?.id !== snapshot.userId ? 'provider-error' : 'updated';
    } catch { return 'provider-error'; }
  };
}

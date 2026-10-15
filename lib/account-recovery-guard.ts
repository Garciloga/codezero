import {validNewAccountPassword} from './account-password-policy.ts';

/** Obtained only from PASSWORD_RECOVERY or a verified type=recovery OTP. */
export type VerifiedRecovery = Readonly<{userId:string;accessToken:string}>;
export type RecoverySessionSnapshot = Readonly<{
  userId:string;accessToken:string;refreshToken:string;expiresAt:number;
}>;
type Session = {user:{id:string};access_token:string;refresh_token:string;expires_at?:number};
export type RecoveryAuth = {
  getSession:()=>Promise<{data:{session:Session|null};error:unknown}>;
  getUser:(jwt?:string)=>Promise<{data:{user:{id:string}|null};error:unknown}>;
};
export type RecoveryUpdateResult = 'updated'|'invalid-session'|'invalid-password'|'provider-error';
export type FrozenPasswordUpdater = (session:RecoverySessionSnapshot,password:string)=>Promise<RecoveryUpdateResult>;

/** Never use the shared client's mutable session to perform the password mutation.
 * Capture and verify the exact recovery token, then delegate to an isolated client.
 * A session switch after the final check still cannot retarget the update.
 */
export async function updatePasswordForVerifiedRecovery(
  auth:RecoveryAuth, proof:VerifiedRecovery|null, newPassword:string,
  updateFrozen:FrozenPasswordUpdater,
):Promise<RecoveryUpdateResult> {
  if (!proof?.userId || !proof.accessToken) return 'invalid-session';
  if (!validNewAccountPassword(newPassword)) return 'invalid-password';
  // Copy before the first await; even a mutable caller object cannot change intent.
  const userId=proof.userId,accessToken=proof.accessToken;
  const matches=(session:Session|null)=>session?.user.id===userId && session.access_token===accessToken;
  try {
    const current=await auth.getSession(), session=current.data.session;
    if (current.error || !matches(session) || !session?.refresh_token ||
      !Number.isFinite(session.expires_at) || session.expires_at!*1000<=Date.now()) return 'invalid-session';
    const snapshot=Object.freeze({userId,accessToken,refreshToken:session.refresh_token,expiresAt:session.expires_at!});
    const identity=await auth.getUser(snapshot.accessToken);
    if (identity.error || identity.data.user?.id!==snapshot.userId) return 'invalid-session';
    const latest=await auth.getSession();
    if (latest.error || !matches(latest.data.session) || snapshot.expiresAt*1000<=Date.now()) return 'invalid-session';
    return await updateFrozen(snapshot,newPassword);
  } catch { return 'provider-error'; }
}

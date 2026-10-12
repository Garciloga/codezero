/**
 * Recovery safety barrier. The user ID must come from a verified recovery event
 * or a type=recovery OTP already authenticated with Supabase, never from a form.
 * Checking the currently authenticated identity is still not a substitute for
 * provider-level recovery-token validation or a real isolated E2E test.
 */
type RecoveryAuth = {
  getUser: () => Promise<{ data: { user: { id: string } | null }; error: unknown }>;
  updateUser: (attrs: { password: string }) => Promise<{ error: unknown }>;
};

export type RecoveryUpdateResult = "updated" | "invalid-session" | "provider-error";

/**
 * Do not call updateUser if the recovery identity and current auth identity differ.
 * All network errors fail closed, and no email/identity details enter the result.
 */
export async function updatePasswordForVerifiedRecovery(
  auth: RecoveryAuth,
  recoveredUserId: string | null,
  newPassword: string
): Promise<RecoveryUpdateResult> {
  if (!recoveredUserId) return "invalid-session";
  try {
    const { data, error } = await auth.getUser();
    if (error || !data?.user?.id || data.user.id !== recoveredUserId) {
      return "invalid-session";
    }
    const updated = await auth.updateUser({ password: newPassword });
    return updated.error ? "provider-error" : "updated";
  } catch {
    return "provider-error";
  }
}

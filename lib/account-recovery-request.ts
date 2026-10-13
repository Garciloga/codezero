import {
  accountEmailFailureMessage,
  accountRecoveryNeutralConfirmation,
  type AccountEmailFailure,
} from "./account-email-feedback.ts";

export type RecoveryRequestAuth = {
  resetPasswordForEmail(
    email: string,
    options: { redirectTo: string }
  ): Promise<{ error: AccountEmailFailure | null }>;
};

const UNAVAILABLE = "No pudimos conectar. Intenta de nuevo en unos momentos.";
const INVALID_EMAIL = "Escribe un correo válido para solicitar la recuperación.";

/**
 * Account-agnostic messaging: never reveal if an email is registered.
 * The returned confirmation does not promise that SMTP delivered a message.
 */
export async function requestAccountRecovery(
  auth: RecoveryRequestAuth,
  emailInput: string,
  browserOrigin: string
): Promise<string> {
  const email = emailInput.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return INVALID_EMAIL;
  }
  let redirectTo: string;
  try {
    const origin = new URL(browserOrigin);
    if (!["http:", "https:"].includes(origin.protocol) || origin.origin !== browserOrigin) {
      return UNAVAILABLE;
    }
    redirectTo = new URL("/reset-password", origin).toString();
  } catch {
    return UNAVAILABLE;
  }
  try {
    const { error } = await auth.resetPasswordForEmail(email, { redirectTo });
    return error ? accountEmailFailureMessage(error, "recovery") : accountRecoveryNeutralConfirmation;
  } catch {
    return UNAVAILABLE;
  }
}

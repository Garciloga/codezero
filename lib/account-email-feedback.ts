/**
 * Commercial access messaging for Supabase Auth.
 * Never expose whether an email address is registered.
 * Neither a successful Auth API response nor a delivered link establishes delivery.
 */
export type AccountEmailFailure = {
  status?: number | null;
  code?: string | null;
  message?: string | null;
};

export function accountEmailRateLimited(error: AccountEmailFailure | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code ?? "").toLowerCase();
  return error.status === 429 ||
    code === "over_email_send_rate_limit" ||
    code === "email_rate_limit_exceeded" ||
    code === "over_request_rate_limit";
}

export function accountEmailFailureMessage(
  error: AccountEmailFailure | null | undefined,
  action: "signup" | "recovery"
): string {
  if (accountEmailRateLimited(error)) {
    return "El servicio de correos llegó a su límite temporal. Evita intentarlo repetidamente y contacta a soporte si necesitas acceso.";
  }
  // Existence-specific provider errors must be indistinguishable from acceptance.
  const code=String(error?.code??'').toLowerCase();
  if (['email_not_found','user_not_found','user_banned','user_already_exists','email_exists'].includes(code)) {
    return action === 'recovery' ? accountRecoveryNeutralConfirmation : accountSignupNeutralConfirmation;
  }
  return action === "signup"
    ? "No pudimos completar el registro. Revisa tus datos o solicita ayuda; si ya tienes cuenta, inicia sesión o recupera tu acceso."
    : "No pudimos procesar la solicitud de recuperación. Intenta más tarde o contacta a soporte.";
}

export const accountRecoveryNeutralConfirmation =
  "Si existe una cuenta asociada con ese correo y el servicio está disponible, recibirás instrucciones para restablecer tu contraseña.";

// A successful signup response without a session does not prove a new account
// was created or that an email was delivered (Supabase may hide duplicates).
export const accountSignupNeutralConfirmation =
  "Si tu cuenta requiere confirmación y el servicio de correos está disponible, recibirás instrucciones. Si no llegan, revisa spam o pide ayuda a soporte sin repetir solicitudes continuamente.";

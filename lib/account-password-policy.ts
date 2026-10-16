/** Keep onboarding/reset UI aligned with Supabase's local QA policy. */
export const MINIMUM_NEW_PASSWORD_LENGTH = 12;

export function validNewAccountPassword(value: string): boolean {
  return typeof value === "string" &&
    value.length >= MINIMUM_NEW_PASSWORD_LENGTH;
}

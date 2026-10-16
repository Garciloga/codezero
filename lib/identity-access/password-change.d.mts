export declare function validPasswordChange(current: unknown, next: unknown): boolean;
export declare function verifyCurrentPasswordWithIsolatedClient(
  createClient: () => Promise<import('@supabase/supabase-js').SupabaseClient> | import('@supabase/supabase-js').SupabaseClient,
  email: string, password: string
): Promise<string | null>;
export declare function changeAuthenticatedPassword(
  auth: import('@supabase/supabase-js').SupabaseClient['auth'],
  verifyOldPassword: (email: string, password: string) => Promise<string | null>,
  currentPassword: string, nextPassword: string
): Promise<204 | 400 | 401 | 403 | 422 | 503>;
export declare function readSmallPasswordChangeJson(request: Request, maxBytes?: number): Promise<
  {status: number; currentPassword?: string; newPassword?: string}
>;

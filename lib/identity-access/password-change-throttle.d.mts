export declare function authorizePasswordChangeAttempt(
  auth: import('@supabase/supabase-js').SupabaseClient['auth'],
  consume: (bucketKey: string, limit: number, windowSeconds: number) => Promise<{allowed: boolean; retry_after_seconds?: number}>
): Promise<{status: number; retryAfter?: number}>;

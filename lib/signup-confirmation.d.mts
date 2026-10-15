type ConfirmationError = { code?: string; name?: string; status?: number };
type ConfirmationClient = { auth: {
  exchangeCodeForSession(code: string): Promise<{ data: { session: { user: { id: string } } | null }; error: ConfirmationError | null }>;
  getUser(): Promise<{ data: { user: { id: string; email_confirmed_at?: string } | null }; error: ConfirmationError | null }>;
} };
export function confirmSignup(requestUrl: string, createClient: () => Promise<ConfirmationClient>): Promise<"verified" | "invalid" | "unavailable">;

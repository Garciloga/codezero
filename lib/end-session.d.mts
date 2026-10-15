export function endSession(createClient: () => Promise<{auth: {signOut: () => Promise<{error: unknown}>}}> ): Promise<boolean>;

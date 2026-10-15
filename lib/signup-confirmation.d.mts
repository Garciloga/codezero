export function confirmSignup(requestUrl: string, createClient: () => Promise<any>): Promise<"verified" | "invalid" | "unavailable">;

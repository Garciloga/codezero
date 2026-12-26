export const REHIRE_ROLES: string[];
export function validRehireInput(input: { userId: unknown; startDate: unknown; jobTitle: unknown; role: unknown }):
  | { ok: true; userId: string; startDate: string; jobTitle: string; role: string }
  | { ok: false; error: string };
export function rehireErrorCode(message: unknown): string;
export const REHIRE_MESSAGES: Record<string, string>;

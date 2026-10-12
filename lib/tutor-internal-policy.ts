/**
 * Internal QA only. These gates are independent from the paid AI Tutor add-on,
 * price identifiers and monthly customer consumption.
 * The server controls all inputs; never use NEXT_PUBLIC_* for these variables.
 */
export type TutorInternalProvider = "gemini" | "openai";
export type InternalTutorConfig = {
  provider: TutorInternalProvider;
  apiKey: string;
  model: string;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const modelId = /^[a-zA-Z0-9_.-]{3,80}$/;
export const INTERNAL_TUTOR_DAILY_ATTEMPT_LIMIT = 6;
export const INTERNAL_TUTOR_MAX_OUTPUT_TOKENS = 384;

export function internalTutorConfig(env: Record<string,string|undefined>, userId: string): InternalTutorConfig | null {
  if (env.GARCILOGA_TUTOR_INTERNAL_PREVIEW !== "1" || !uuid.test(userId)) return null;
  const allowed = (env.GARCILOGA_TUTOR_INTERNAL_USERS ?? "")
    .split(",").map(x => x.trim().toLowerCase()).filter(x => uuid.test(x));
  if (!allowed.includes(userId.toLowerCase())) return null;
  const provider = env.AI_TUTOR_INTERNAL_PROVIDER ?? "gemini";
  if (provider !== "gemini" && provider !== "openai") return null;
  // No accidental paid-provider traffic. A future, separately approved internal
  // paid-provider experiment needs this explicit server-side approval gate.
  if (provider === "openai" && env.GARCILOGA_TUTOR_INTERNAL_PAID_PROVIDER_APPROVED !== "1") return null;
  const apiKey = provider === "gemini" ? env.GEMINI_API_KEY : env.OPENAI_API_KEY;
  const model = env.AI_TUTOR_INTERNAL_MODEL ?? (provider === "gemini" ? "gemini-2.5-flash" : "");
  if (!apiKey?.trim() || !modelId.test(model) || model.toLowerCase().includes("live")) return null;
  return { provider, apiKey, model };
}

export function internalDailyBucket(userId: string, now: Date): string {
  if (!uuid.test(userId) || !Number.isFinite(now.getTime())) throw Error("INVALID_PREVIEW_USER");
  // Distinct UTC-day buckets, no PII or prompts; the database rate-limit RPC
  // remains atomic across multiple Vercel instances.
  return "tutor-internal-qa:" + userId.toLowerCase() + ":" + now.toISOString().slice(0,10);
}

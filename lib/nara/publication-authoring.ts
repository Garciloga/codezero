import { createHash } from "node:crypto";

/**
 * Owner-only editorial authoring. Never grants approval or contacts providers.
 * Targets come exclusively from trusted SERVER configuration, not the browser.
 */
export const NARA_MARKETING_WORKSPACE = "garciloga-marketing";
export type Target = Readonly<{
  provider: "buffer" | "metricool";
  channel: "linkedin" | "facebook" | "instagram" | "tiktok";
  accountId: string;
  accountIdentity: string; // Stable network identity, shared across providers for the same social account.
  label: string;
}>;
export type Draft = Readonly<{
  workspaceId: typeof NARA_MARKETING_WORKSPACE;
  provider: Target["provider"];
  channel: Target["channel"];
  accountId: string;
  accountIdentity: string;
  payload: { text: string; locale: "es" | "en"; media: [] };
  dueAt: string;
  contentHash: string;
}>;

function isTarget(raw: unknown): raw is Target {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const t = raw as Record<string, unknown>;
  return (t.provider === "buffer" || t.provider === "metricool") &&
    ["linkedin", "facebook", "instagram", "tiktok"].includes(String(t.channel)) &&
    typeof t.accountId === "string" && /^[a-zA-Z0-9:_-]{3,120}$/.test(t.accountId) &&
    typeof t.accountIdentity === "string" &&
    /^[a-z0-9:_-]{3,120}$/.test(t.accountIdentity) &&
    t.accountIdentity.startsWith(String(t.channel) + ":") &&
    typeof t.label === "string" && t.label.trim().length > 0 && t.label.length <= 100;
}
export function configuredTargets(raw: string | undefined): Target[] {
  if (!raw) return [];
  try {
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values) || values.length > 20 || !values.every(isTarget)) return [];
    const providerIds = new Set<string>();
    const canonicalIds = new Set<string>();
    for (const target of values) {
      const providerKey = JSON.stringify([target.provider, target.channel, target.accountId]);
      const canonicalKey = JSON.stringify([target.provider, target.channel, target.accountIdentity]);
      // Conflicting or duplicated mappings make the ENTIRE configuration invalid.
      if (providerIds.has(providerKey) || canonicalIds.has(canonicalKey)) return [];
      providerIds.add(providerKey);
      canonicalIds.add(canonicalKey);
    }
    return values;
  } catch { return []; }
}
export function buildDraft(
  input: unknown, targets: readonly Target[], nowMs = Date.now()
): Draft {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("INVALID_DRAFT");
  const data = input as Record<string, unknown>;
  if (data.locale !== "es" && data.locale !== "en") throw Error("INVALID_LOCALE");
  if (typeof data.text !== "string") throw Error("INVALID_TEXT");
  const text = data.text.normalize("NFC").replace(/\r\n?/g, "\n").trim();
  if (text.length < 1 || text.length > 5000) throw Error("INVALID_TEXT");
  if (typeof data.dueAt !== "string") throw Error("INVALID_DATE");
  const timestamp = Date.parse(data.dueAt);
  if (!Number.isFinite(timestamp) || timestamp < nowMs + 60_000 ||
      timestamp > nowMs + 366 * 24 * 3600_000) throw Error("INVALID_DATE");
  if (data.media !== undefined && (!Array.isArray(data.media) || data.media.length !== 0))
    throw Error("MEDIA_NOT_SUPPORTED_YET");
  const target = targets.find(t => t.provider === data.provider &&
    t.channel === data.channel && t.accountId === data.accountId);
  if (!target) throw Error("TARGET_NOT_CONFIGURED");
  const payload: Draft["payload"] = { text, locale: data.locale, media: [] };
  const workspaceId = NARA_MARKETING_WORKSPACE;
  const contentHash = createHash("sha256").update(JSON.stringify([
    workspaceId,target.channel,target.accountIdentity,payload.locale,payload.text,payload.media
  ]),"utf8").digest("hex");
  return { workspaceId,provider:target.provider,channel:target.channel,
    accountId:target.accountId,accountIdentity:target.accountIdentity,payload,dueAt:new Date(timestamp).toISOString(),contentHash };
}

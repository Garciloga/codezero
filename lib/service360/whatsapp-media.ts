import { MAX_ATTACHMENT_BYTES, validateAttachment } from "./content-safety.ts";

/**
 * Secure WhatsApp media retrieval: resolves a Meta media ID through Graph,
 * downloads only from Meta's lookaside host with the bearer token, enforces
 * size limits while streaming, and validates type/extension/magic bytes before
 * handing bytes to private storage. The caller stores them in a private bucket
 * scoped to the organization; nothing is public.
 */
export type MediaResult =
  | { ok: true; bytes: Uint8Array; contentType: string; filename: string; sha256: string }
  | { ok: false; reason: string; retry: boolean };

const MEDIA_ID = /^[A-Za-z0-9_-]{1,128}$/;
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf",
  "audio/ogg": "ogg", "audio/mpeg": "mp3", "video/mp4": "mp4", "text/plain": "txt",
};

function isMetaMediaHost(url: URL) {
  return url.protocol === "https:" && (url.hostname === "lookaside.fbsbx.com" || url.hostname.endsWith(".fbcdn.net")) && !url.username && !url.password;
}

async function readLimited(response: Response, limit: number) {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.byteLength; }
  return out;
}

export async function downloadWhatsAppMedia(input: {
  mediaId: string; graphVersion: string; accessToken: string; filename?: string; fetcher?: typeof fetch;
}): Promise<MediaResult> {
  const fetcher = input.fetcher ?? fetch;
  if (!MEDIA_ID.test(input.mediaId) || !/^v\d{1,3}\.\d$/.test(input.graphVersion) || !input.accessToken) return { ok: false, reason: "invalid_input", retry: false };
  const auth = { Authorization: `Bearer ${input.accessToken}` };
  let meta: Response;
  try {
    meta = await fetcher(`https://graph.facebook.com/${input.graphVersion}/${input.mediaId}`, { headers: auth, redirect: "error", signal: AbortSignal.timeout(10_000) });
  } catch { return { ok: false, reason: "network", retry: true }; }
  if (meta.status === 429 || meta.status >= 500) return { ok: false, reason: "provider_unavailable", retry: true };
  if (!meta.ok) return { ok: false, reason: "media_not_found", retry: false };
  const info = await meta.json().catch(() => null) as { url?: unknown; mime_type?: unknown; file_size?: unknown; sha256?: unknown } | null;
  if (!info || typeof info.url !== "string" || typeof info.mime_type !== "string") return { ok: false, reason: "invalid_metadata", retry: false };
  if (typeof info.file_size === "number" && info.file_size > MAX_ATTACHMENT_BYTES) return { ok: false, reason: "too_large", retry: false };
  let url: URL;
  try { url = new URL(info.url); } catch { return { ok: false, reason: "invalid_metadata", retry: false }; }
  if (!isMetaMediaHost(url)) return { ok: false, reason: "untrusted_host", retry: false };
  let file: Response;
  try {
    file = await fetcher(url, { headers: auth, redirect: "error", signal: AbortSignal.timeout(30_000) });
  } catch { return { ok: false, reason: "network", retry: true }; }
  if (file.status === 429 || file.status >= 500) return { ok: false, reason: "provider_unavailable", retry: true };
  if (!file.ok) return { ok: false, reason: "download_failed", retry: false };
  const bytes = await readLimited(file, MAX_ATTACHMENT_BYTES);
  if (!bytes) return { ok: false, reason: "too_large", retry: false };
  const contentType = info.mime_type.toLowerCase().split(";")[0].trim().replace(/^audio\/ogg.*$/, "audio/ogg");
  const extension = EXTENSIONS[contentType];
  if (!extension) return { ok: false, reason: "unsupported_type", retry: false };
  const base = (input.filename ?? "").replace(/\.[^.]*$/, "").trim() || `whatsapp-${input.mediaId}`;
  const verdict = validateAttachment(`${base}.${extension}`, contentType, bytes);
  if (!verdict.ok) return { ok: false, reason: verdict.reason, retry: false };
  const digest = Buffer.from(await crypto.subtle.digest("SHA-256", bytes)).toString("hex");
  if (typeof info.sha256 === "string" && /^[a-f0-9]{64}$/i.test(info.sha256) && info.sha256.toLowerCase() !== digest) {
    return { ok: false, reason: "checksum_mismatch", retry: false };
  }
  return { ok: true, bytes, contentType: verdict.contentType, filename: verdict.filename, sha256: digest };
}

/** Private, org-scoped storage key; never derived from user-controlled names. */
export function whatsAppMediaStorageKey(organizationId: string, ticketId: string, sha256: string, contentType: string) {
  if (![organizationId, ticketId].every((id) => /^[0-9a-f-]{36}$/i.test(id)) || !/^[a-f0-9]{64}$/.test(sha256)) throw new Error("invalid_key");
  return `${organizationId}/${ticketId}/whatsapp/${sha256}.${EXTENSIONS[contentType] ?? "bin"}`;
}

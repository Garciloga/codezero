// Embeddable web chat helpers. Origins are validated again in PostgreSQL; this
// copy guards the response headers so a bad value can never widen the CSP.
const ORIGIN = /^https:\/\/([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(:[0-9]{1,5})?$/;
export const MAX_EMBED_ORIGINS = 5;

export function parseEmbedOrigins(input: unknown): string[] | null {
  if (typeof input !== "string" || input.length > 1200) return null;
  const origins = [...new Set(input.split(/[\s,]+/).map((value) => value.trim().toLowerCase().replace(/\/$/, "")).filter(Boolean))];
  if (origins.length > MAX_EMBED_ORIGINS || origins.some((origin) => origin.length > 200 || !ORIGIN.test(origin))) return null;
  return origins.sort();
}

export function embedFrameAncestors(origins: unknown): string {
  const safe = Array.isArray(origins)
    ? origins.filter((origin): origin is string => typeof origin === "string" && origin.length <= 200 && ORIGIN.test(origin)).slice(0, MAX_EMBED_ORIGINS)
    : [];
  return safe.length ? `frame-ancestors ${safe.join(" ")}` : "frame-ancestors 'none'";
}

export function embedHeaders(origins: unknown): Record<string, string> {
  return {
    "Content-Security-Policy": [
      "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:", "font-src 'self' data:", "connect-src 'self'",
      embedFrameAncestors(origins), "base-uri 'self'", "object-src 'none'", "form-action 'self'",
    ].join("; "),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cache-Control": "private, no-store, max-age=0",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
  };
}

export function embedSnippet(appOrigin: string, channelId: string, language: string) {
  return `<script src="${appOrigin}/service360-widget.js" data-channel="${channelId}" data-lang="${language}" defer></script>`;
}

export const EMBED_PATH = /^\/service-360\/embed\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

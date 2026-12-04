/**
 * Embeddable Service 360° chat widget: configuration validation, domain
 * allowlist and the installation snippet. The widget opens the existing public
 * web channel (`/service-360/web/<channelId>`) in an isolated iframe, so it
 * reuses its token, rate limits, 7-day continuity and brand palette.
 */
export type WidgetConfig = {
  channelId: string;
  title: string;
  color: string;
  position: "bottom-right" | "bottom-left";
  welcome: string;
  logoUrl?: string;
  allowedOrigins: string[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "localhost")) return null;
    if (!/^[a-z0-9.-]+$/i.test(url.hostname) || url.username || url.password || (url.pathname !== "/" && url.pathname !== "") || url.search || url.hash) return null;
    return url.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function validateWidgetConfig(config: WidgetConfig): string[] {
  const errors: string[] = [];
  if (!UUID.test(config.channelId)) errors.push("channel");
  if (!config.title.trim() || config.title.length > 60) errors.push("title");
  if (!/^#[0-9a-f]{6}$/i.test(config.color)) errors.push("color");
  if (!["bottom-right", "bottom-left"].includes(config.position)) errors.push("position");
  if (config.welcome.length > 280) errors.push("welcome");
  if (config.logoUrl && !/^https:\/\/[^\s"'<>]+$/.test(config.logoUrl)) errors.push("logo");
  if (!config.allowedOrigins.length || config.allowedOrigins.length > 20 || config.allowedOrigins.some((origin) => normalizeOrigin(origin) !== origin)) errors.push("origins");
  return errors;
}

/** Exact origin match only (no wildcards); missing Origin is rejected. */
export function isWidgetOriginAllowed(origin: string | null, allowedOrigins: string[]) {
  const normalized = origin ? normalizeOrigin(origin) : null;
  return !!normalized && allowedOrigins.includes(normalized);
}

/** Contrast-safe text color for the launcher button. */
export function widgetTextColor(hex: string) {
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#111827" : "#ffffff";
}

export function widgetInstallSnippet(baseUrl: string, config: WidgetConfig) {
  if (validateWidgetConfig(config).length) throw new Error("invalid_widget");
  const origin = normalizeOrigin(baseUrl);
  if (!origin) throw new Error("invalid_base_url");
  const attrs = { "data-channel": config.channelId, "data-title": config.title, "data-color": config.color, "data-position": config.position, "data-welcome": config.welcome };
  const encoded = Object.entries(attrs).map(([key, value]) => `${key}="${value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}"`).join(" ");
  return `<script async src="${origin}/service360-widget.js" ${encoded}></script>`;
}

/** Content-Security-Policy frame-ancestors value for the widget iframe. */
export function widgetFrameAncestors(allowedOrigins: string[]) {
  return `frame-ancestors ${allowedOrigins.filter((origin) => normalizeOrigin(origin) === origin).join(" ") || "'none'"}`;
}

/** Simple per-visitor spam guard: limits messages per minute and repeated identical text. */
export function widgetSpamVerdict(history: { at: number; body: string }[], next: { at: number; body: string }, perMinute = 10) {
  const recent = history.filter((item) => next.at - item.at < 60_000);
  if (recent.length >= perMinute) return "rate_limited";
  if (recent.filter((item) => item.body.trim() === next.body.trim()).length >= 2) return "duplicate";
  if ((next.body.match(/https?:\/\//g) ?? []).length > 3) return "too_many_links";
  return "ok";
}

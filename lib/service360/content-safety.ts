/**
 * Content safety for Service 360° email and file channels: HTML sanitization
 * with an allowlist (no scripts, handlers, external fetches or forms), attachment
 * validation by declared type, extension and magic bytes, and CC/BCC parsing.
 * Antivirus scanning is an external dependency; files that pass here are still
 * stored privately and served only through authorized downloads.
 */
const ALLOWED_TAGS = new Set(["p", "br", "b", "strong", "i", "em", "u", "s", "ul", "ol", "li", "blockquote", "pre", "code",
  "h1", "h2", "h3", "h4", "table", "thead", "tbody", "tr", "td", "th", "a", "img", "span", "div", "hr"]);
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|noscript|template|svg|math|form|textarea|select|head|title)\b[\s\S]*?<\/\1\s*>/gi;

function safeUrl(value: string, kind: "href" | "src") {
  const decoded = value.replace(/&#x?[0-9a-f]+;?/gi, "").replace(/[\u0000- ]/g, "").toLowerCase();
  if (kind === "src") return /^cid:[\w.@-]{1,200}$/i.test(value.trim()) ? value.trim() : null; // inline images only
  return /^(https:|mailto:)/.test(decoded) ? value.trim() : null;
}

const escapeAttr = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function sanitizeEmailHtml(html: string, maxLength = 512 * 1024): string {
  let source = html.slice(0, maxLength).replace(/<!--[\s\S]*?-->/g, "").replace(DROP_WITH_CONTENT, "");
  source = source.replace(/<(script|style|iframe|object|embed|svg|math|form)\b[^>]*>/gi, "");
  return source.replace(/<\/?([a-z][a-z0-9]*)\b([^>]*)>/gi, (whole, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return "";
    if (whole.startsWith("</")) return `</${tag}>`;
    const attrs: string[] = [];
    for (const match of rawAttrs.matchAll(/([a-z-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      const name = match[1].toLowerCase();
      const value = match[3] ?? match[4] ?? match[5] ?? "";
      if (tag === "a" && name === "href") {
        const url = safeUrl(value, "href");
        if (url) attrs.push(`href="${escapeAttr(url)}"`, 'rel="noopener noreferrer nofollow"', 'target="_blank"');
      } else if (tag === "img" && name === "src") {
        const url = safeUrl(value, "src");
        if (url) attrs.push(`src="${escapeAttr(url)}"`);
      } else if ((tag === "img" && name === "alt") || ((tag === "td" || tag === "th") && name === "colspan")) {
        attrs.push(`${name}="${escapeAttr(value.slice(0, 200))}"`);
      }
    }
    if (tag === "img" && !attrs.some((attr) => attr.startsWith("src="))) return "";
    return `<${tag}${attrs.length ? " " + attrs.join(" ") : ""}>`;
  });
}

const BLOCKED_EXTENSIONS = /\.(exe|dll|bat|cmd|com|scr|msi|msp|ps1|psm1|vbs|vbe|js|jse|jar|wsf|wsh|hta|cpl|lnk|reg|sh|app|dmg|iso|img|apk|html?|svg|xhtml|docm|xlsm|pptm)$/i;
const SIGNATURES: Record<string, { ext: RegExp; magic: number[][] }> = {
  "application/pdf": { ext: /\.pdf$/i, magic: [[0x25, 0x50, 0x44, 0x46, 0x2d]] },
  "image/png": { ext: /\.png$/i, magic: [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]] },
  "image/jpeg": { ext: /\.jpe?g$/i, magic: [[0xff, 0xd8, 0xff]] },
  "image/gif": { ext: /\.gif$/i, magic: [[0x47, 0x49, 0x46, 0x38]] },
  "image/webp": { ext: /\.webp$/i, magic: [[0x52, 0x49, 0x46, 0x46]] },
  "text/plain": { ext: /\.(txt|csv)$/i, magic: [] },
  "audio/ogg": { ext: /\.(ogg|opus)$/i, magic: [[0x4f, 0x67, 0x67, 0x53]] },
  "audio/mpeg": { ext: /\.mp3$/i, magic: [[0x49, 0x44, 0x33], [0xff, 0xfb], [0xff, 0xf3]] },
  "video/mp4": { ext: /\.mp4$/i, magic: [] }, // ftyp box checked below
};
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export type AttachmentVerdict = { ok: true; contentType: string; filename: string } | { ok: false; reason: string };

export function validateAttachment(filename: string, contentType: string, bytes: Uint8Array): AttachmentVerdict {
  const name = filename.normalize("NFC").replace(/[\u0000-\u001f\\/<>:"|?*]/g, "_").trim().slice(0, 160);
  const type = contentType.toLowerCase().split(";")[0].trim();
  if (!name || name.startsWith(".")) return { ok: false, reason: "invalid_name" };
  if (BLOCKED_EXTENSIONS.test(name) || /\.(exe|js|bat|scr|com)\.[a-z0-9]+$/i.test(name)) return { ok: false, reason: "blocked_extension" };
  const signature = SIGNATURES[type];
  if (!signature) return { ok: false, reason: "unsupported_type" };
  if (!signature.ext.test(name)) return { ok: false, reason: "extension_mismatch" };
  if (bytes.byteLength === 0) return { ok: false, reason: "empty" };
  if (bytes.byteLength > MAX_ATTACHMENT_BYTES) return { ok: false, reason: "too_large" };
  const head = (magic: number[]) => magic.every((byte, index) => bytes[index] === byte);
  if (signature.magic.length && !signature.magic.some(head)) return { ok: false, reason: "content_mismatch" };
  if (type === "video/mp4" && String.fromCharCode(...bytes.slice(4, 8)) !== "ftyp") return { ok: false, reason: "content_mismatch" };
  if (type === "text/plain" && bytes.slice(0, 4096).some((byte) => byte === 0)) return { ok: false, reason: "content_mismatch" };
  return { ok: true, contentType: type, filename: name };
}

const EMAIL = /^[^\s@<>(),;:"]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

/** Parses a CC/BCC list; rejects the whole list if any entry is invalid. Max 20 unique recipients. */
export function parseRecipientList(raw: string, max = 20): string[] | null {
  const items = raw.split(/[,;\n]/).map((item) => item.trim().toLowerCase()).filter(Boolean);
  if (items.some((item) => !EMAIL.test(item))) return null;
  const unique = [...new Set(items)];
  return unique.length <= max ? unique : null;
}

/** Appends an agent/brand signature as escaped plain text. */
export function withSignature(body: string, signature: { agent?: string; brand?: string; footer?: string }) {
  const lines = [signature.agent, signature.brand, signature.footer].map((line) => line?.trim()).filter(Boolean).map((line) => line!.slice(0, 200));
  return lines.length ? `${body.trimEnd()}\n\n-- \n${lines.join("\n")}` : body;
}

/** Detects auto-replies and bounces so they never trigger another auto-response (mail loops). */
export function isAutomatedEmail(headers: Record<string, string | undefined>) {
  const get = (name: string) => (headers[name] ?? headers[name.toLowerCase()] ?? "").toLowerCase();
  return (get("Auto-Submitted") !== "" && get("Auto-Submitted") !== "no") || /bulk|list|junk|auto_reply/.test(get("Precedence")) ||
    get("X-Autoreply") !== "" || get("X-Autorespond") !== "" || get("List-Id") !== "" || /^(mailer-daemon|postmaster)@/.test(get("From").replace(/^.*</, ""));
}

/**
 * Upload hardening for screening documents: the declared MIME type must match the file signature
 * (magic bytes), active content inside PDFs is rejected, and a SHA-256 fingerprint is computed for
 * duplicate detection. This is a defensive filter, not an antivirus engine; a malware-scanning
 * provider can be plugged in later through the integrations center.
 */
import { createHash } from "node:crypto";

export const ALLOWED_MIME = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;
export const MAX_BYTES = 10 * 1024 * 1024;

export function sniffMime(buf: Uint8Array): string | null {
  const b = (i: number) => buf[i];
  if (buf.length >= 5 && b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46 && b(4) === 0x2d) return "application/pdf";
  if (buf.length >= 8 && b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47 && b(4) === 0x0d && b(5) === 0x0a && b(6) === 0x1a && b(7) === 0x0a) return "image/png";
  if (buf.length >= 3 && b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "image/jpeg";
  if (buf.length >= 12 && b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50) return "image/webp";
  return null;
}

/** PDF features that execute or launch content. Legitimate scanned documents do not need them. */
const PDF_ACTIVE = [/\/JavaScript\b/, /\/JS\s*[(<]/, /\/Launch\b/, /\/EmbeddedFile\b/, /\/RichMedia\b/, /\/XFA\b/, /\/OpenAction\s*<<[^>]*\/S\s*\/JavaScript/];

export type FileInspection =
  | { ok: true; mime: string; sha256: string }
  | { ok: false; error: "SCREENING_INVALID_EVIDENCE" | "SCREENING_FILE_SIGNATURE_MISMATCH" | "SCREENING_FILE_ACTIVE_CONTENT" };

export function inspectUpload(buf: Uint8Array, declaredMime: string): FileInspection {
  if (!buf.length || buf.length > MAX_BYTES || !(ALLOWED_MIME as readonly string[]).includes(declaredMime)) return { ok: false, error: "SCREENING_INVALID_EVIDENCE" };
  const sniffed = sniffMime(buf);
  if (!sniffed || sniffed !== declaredMime) return { ok: false, error: "SCREENING_FILE_SIGNATURE_MISMATCH" };
  if (sniffed === "application/pdf") {
    const text = Buffer.from(buf).toString("latin1");
    if (PDF_ACTIVE.some(re => re.test(text))) return { ok: false, error: "SCREENING_FILE_ACTIVE_CONTENT" };
  }
  return { ok: true, mime: sniffed, sha256: createHash("sha256").update(buf).digest("hex") };
}

export function safeFileName(name: string): string {
  const base = (name || "documento").normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
  return base.slice(0, 160) || "documento";
}

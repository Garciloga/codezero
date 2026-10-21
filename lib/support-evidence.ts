import sharp from "sharp";
export const SUPPORT_EVIDENCE_BUCKET = "support-ticket-evidence";
export const MAX_SUPPORT_EVIDENCE_BYTES = 2 * 1024 * 1024;
export async function normalizeSupportEvidence(bytes: Uint8Array, mime: string): Promise<Buffer> {
  if (!bytes.length || bytes.length > MAX_SUPPORT_EVIDENCE_BYTES ||
      !["image/png", "image/jpeg", "image/webp"].includes(mime)) throw new Error("INVALID_IMAGE");
  const image = sharp(bytes, { limitInputPixels: 16000000, animated: false, failOn: "warning" });
  const meta = await image.metadata();
  if (!["png", "jpeg", "webp"].includes(meta.format ?? "") || (meta.pages ?? 1) !== 1) throw new Error("INVALID_IMAGE");
  const normalized = await image.rotate().resize({width: 1440, withoutEnlargement: true})
    .webp({quality: 80, effort: 5}).toBuffer();
  if (normalized.length > MAX_SUPPORT_EVIDENCE_BYTES) throw new Error("INVALID_IMAGE");
  return normalized;
}

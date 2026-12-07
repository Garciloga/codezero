import { asRecord } from "./resend.ts";
import { readExternalBody } from "./external-ingress.ts";
import { isService360Id } from "./values.ts";

const MAX_BYTES = 512 * 1024;
const MAX_DOWNLOADS = 10;
const MAX_STORED = 5;
export type ResendAttachment = { id: string; filename: string; payload: string };

// Download hosts must be explicitly authorized by the deployment. Never forward
// the provider API key to the signed download URL or follow redirects.
export async function receiveResendAttachments(
  emailId: string, key: string, allowedHosts: readonly string[],
  store: (file: ResendAttachment) => Promise<unknown>, fetcher: typeof fetch = fetch,
) {
  if (!isService360Id(emailId) || !allowedHosts.length) return;
  const response = await fetcher("https://api.resend.com/emails/receiving/" + emailId + "/attachments?limit=100", {
    headers: { Authorization: "Bearer " + key }, redirect: "error", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("SERVICE360_ATTACHMENT_LIST");
  const raw = await readExternalBody(response, MAX_BYTES);
  if (raw === null) throw new Error("SERVICE360_ATTACHMENT_LIST");
  const list = asRecord(JSON.parse(raw)).data;
  if (!Array.isArray(list)) throw new Error("SERVICE360_ATTACHMENT_LIST");
  const seen = new Set<string>();
  let attempts = 0;
  let stored = 0;
  for (const item of list.slice(0,100)) {
    if (stored >= MAX_STORED || attempts >= MAX_DOWNLOADS) break;
    const { id, filename, size, content_type, download_url } = asRecord(item);
    if (!isService360Id(id) || seen.has(id.toLowerCase()) || typeof filename !== "string" ||
        filename.length > 120 || !/\.pdf$/i.test(filename) || /[\u0000-\u001f\u007f/\\]/.test(filename) ||
        content_type !== "application/pdf" || typeof size !== "number" || !Number.isInteger(size) ||
        size < 5 || size > MAX_BYTES || typeof download_url !== "string") continue;
    let url: URL;
    try { url = new URL(download_url); } catch { continue; }
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !allowedHosts.includes(url.hostname)) throw new Error("SERVICE360_ATTACHMENT_HOST");
    // Count attempted downloads, including malformed payloads, before fetching.
    seen.add(id.toLowerCase());
    attempts += 1;
    const download = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(10000) });
    if (!download.ok || !download.body) throw new Error("SERVICE360_ATTACHMENT_DOWNLOAD");
    const declared = download.headers.get("content-length");
    if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) !== size)) {
      await download.body.cancel();
      continue;
    }
    const reader = download.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_BYTES || total > size) { await reader.cancel(); break; }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    if (total !== size) continue;
    const binary = Buffer.concat(chunks);
    if (binary.subarray(0,5).toString("ascii") !== "%PDF-") continue;
    const result = await store({id:id.toLowerCase(),filename,payload:binary.toString("base64")});
    if (!["stored","duplicate","limit"].includes(String(result))) throw new Error("SERVICE360_ATTACHMENT_STORE");
    if (result === "limit") break;
    stored += 1;
  }
}

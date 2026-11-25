import { createHash } from "node:crypto";
import { createAdminSupabase } from "../../../../../lib/admin";
import { ALLOWED, extensionMatches, sanitizeFilename, sniffKind } from "../../../../../lib/employee-documents/policy";
import { isUuid, json } from "../../../../../lib/employee-documents/server";
import { consumeRateLimit } from "../../../../../lib/rate-limit";
import { isTrustedBrowserRequest } from "../../../../../lib/security";
import { createServerSupabase } from "../../../../../lib/supabase-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bucket = "inventory-asset-evidence";
const maxBytes = 4 * 1024 * 1024;
const kinds = new Set(["photo", "condition_photo", "invoice", "warranty", "repair_report"]);

async function readBytes(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return size ? Buffer.concat(chunks, size) : null;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function POST(req: Request) {
  if (!isTrustedBrowserRequest(req)) return json({ error: "INVALID_ORIGIN" }, 403);
  const params = new URL(req.url).searchParams;
  const org = params.get("empresa"), asset = params.get("assetId"), kind = params.get("kind") ?? "";
  const id = params.get("requestId");
  if (!isUuid(org) || !isUuid(asset) || !isUuid(id) || !kinds.has(kind)) return json({ error: "INVALID_EVIDENCE" }, 400);
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: "NOT_FOUND" }, 404);

  const check = async () => {
    const { data, error } = await supabase.rpc("inventory_evidence_access", { p_org: org, p_asset: asset, p_kind: "upload" });
    return !error && data?.allowed === true && (kind !== "invoice" || data?.can_view_cost === true);
  };
  if (!(await check())) return json({ error: "NOT_FOUND" }, 404);
  const rate = await consumeRateLimit(`inventory-evidence:${user.id}`, 30, 600);
  if (!rate.allowed) return json({ error: "RATE_LIMITED" }, 429);
  const bytes = await readBytes(req).catch(() => null);
  if (!bytes) return json({ error: "INVALID_EVIDENCE_SIZE" }, 400);

  const name = sanitizeFilename(params.get("filename") ?? "");
  if (!name || name.length > 200) return json({ error: "INVALID_EVIDENCE_FORMAT" }, 400);
  const format = sniffKind(bytes, name);
  if ((format !== "jpeg" && format !== "png" && format !== "pdf") || !extensionMatches(format, name)
    || (format === "pdf" && (kind === "photo" || kind === "condition_photo"))) {
    return json({ error: "INVALID_EVIDENCE_FORMAT" }, 400);
  }

  const path = `${org.toLowerCase()}/${asset.toLowerCase()}/${id.toLowerCase()}`;
  const contentType = ALLOWED[format].mime;
  const admin = createAdminSupabase();
  const storage = admin.storage.from(bucket);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const readRecord = () => supabase.rpc("inventory_evidence_access", {
    p_org: org, p_asset: asset, p_kind: "download", p_file: id,
  });
  const replay = (record: { object_key?: string; sha256?: string; kind?: string; filename?: string; recorded_by?: string }) =>
    record.object_key === path && record.sha256 === sha256 && record.kind === kind
      && record.filename === name && record.recorded_by === user.id;
  const { data: previous, error: readError } = await readRecord();
  if (readError) return json({ error: "EVIDENCE_RECORD_UNAVAILABLE" }, 503);
  if (previous) {
    return replay(previous) ? json({ id }, 200) : json({ error: "EVIDENCE_REQUEST_CONFLICT" }, 409);
  }

  const { error: uploadError } = await storage.upload(path, bytes, { contentType, upsert: false });
  if (uploadError) {
    const { data: existing } = await storage.download(path);
    if (!existing || existing.size !== bytes.length
      || createHash("sha256").update(Buffer.from(await existing.arrayBuffer())).digest("hex") !== sha256) {
      return json({ error: "UPLOAD_UNAVAILABLE" }, 503);
    }
  }
  if (!(await check())) return json({ error: "NOT_FOUND" }, 404);
  const { error: recordError } = await admin.from("inventory_asset_evidence").insert({
    organization_id: org, asset_id: asset, id, kind, object_key: path, filename: name,
    mime_type: contentType, byte_size: bytes.length, sha256, recorded_by: user.id,
  });
  if (recordError?.code === "23505") {
    const { data: existing } = await readRecord();
    if (existing && replay(existing)) {
      return json({ id }, 200);
    }
    return json({ error: "EVIDENCE_REQUEST_CONFLICT" }, 409);
  }
  if (recordError) {
    // A failed network response may follow a successful commit. Keep the
    // object private so a recovery job can reconcile it without losing bytes.
    return json({ error: "EVIDENCE_RECORD_UNAVAILABLE" }, 503);
  }
  return json({ id }, 201);
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const org = params.get("empresa"), asset = params.get("assetId"), file = params.get("fileId");
  if (!isUuid(org) || !isUuid(asset) || !isUuid(file)) return json({ error: "NOT_FOUND" }, 404);

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("inventory_evidence_access", {
    p_org: org, p_asset: asset, p_kind: "download", p_file: file,
  });
  if (error || !data || typeof data.filename !== "string"
      || data.object_key !== `${org.toLowerCase()}/${asset.toLowerCase()}/${file.toLowerCase()}`) {
    return json({ error: "NOT_FOUND" }, 404);
  }
  const { data: signed } = await createAdminSupabase().storage.from(bucket)
    .createSignedUrl(data.object_key, 60, { download: data.filename });
  if (!signed?.signedUrl) return json({ error: "DOWNLOAD_UNAVAILABLE" }, 503);
  return new Response(null, { status: 302, headers: {
    Location: signed.signedUrl, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer",
  } });
}

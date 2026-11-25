import { createHash } from "node:crypto";
import { createServerSupabase } from "../../../../../lib/supabase-server";
import { BUCKET, documentsActor, isUuid, json, readBody } from "../../../../../lib/employee-documents/server";
import { newRequestReminder, type ReminderRequest } from "../../../../../lib/employee-documents/signature-reminders";
import { sendReminders } from "../../../../../lib/employee-documents/signature-reminders-server";
import { todayMx } from "../../../../../lib/employee-documents/signatures-server";
import { buildPdf } from "../../../../../lib/inventory/pdf.mjs";
import { KINDS, TITLES, responsivaBlocks } from "../../../../../lib/inventory/responsiva.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const maxPdfBytes = 4 * 1024 * 1024;
const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

function rpcFailure(code: string | undefined) {
  if (code === "42501") return json({ error: "FORBIDDEN" }, 403);
  if (code === "23514") return json({ error: "INVALID_ASSET_STATE" }, 409);
  if (code === "23505") return json({ error: "EXISTING_DOCUMENT" }, 409);
  if (code === "22023") return json({ error: "INVALID_REQUEST" }, 422);
  return json({ error: "INVENTORY_UNAVAILABLE" }, 503);
}

export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return json({ error: "INVALID_BODY" }, 400);
  const { organizationId: org, assetId, kind } = body;
  if (!isUuid(org) || !isUuid(assetId) || typeof kind !== "string" || !KINDS.includes(kind)) {
    return json({ error: "INVALID_REQUEST" }, 422);
  }
  const damageNote = typeof body.damageNote === "string" ? body.damageNote.trim() : "";
  if (kind === "damage" && !damageNote) return json({ error: "DAMAGE_NOTE_REQUIRED" }, 422);
  if (damageNote.length > 1000 || (kind !== "damage" && damageNote)) {
    return json({ error: "INVALID_REQUEST" }, 422);
  }

  const actor = await documentsActor(req, org, { mutating: true, rate: ["inv-responsiva", 30] });
  if ("error" in actor) return actor.error;

  const supabase = await createServerSupabase();
  const { data: intent, error: reservationError } = await supabase.rpc("inventory_responsiva_reserve", {
    p_org: org, p_asset: assetId, p_kind: kind, p_note: damageNote,
  });
  if (reservationError) return rpcFailure(reservationError.code);
  const signer = intent?.source?.signer_id;
  if (!isUuid(intent?.id) || !isUuid(intent?.file_id) || !isUuid(intent?.request_id) ||
      !isUuid(signer) || typeof intent.issued_at !== "string" || !Number.isFinite(Date.parse(intent.issued_at)) ||
      typeof intent.completed !== "boolean" || intent.damage_note !== damageNote) {
    return json({ error: "INVENTORY_UNAVAILABLE" }, 503);
  }
  const path = `${org.toLowerCase()}/${signer}/${intent.file_id}`;
  if (intent.object_path !== path) return json({ error: "INVENTORY_UNAVAILABLE" }, 503);

  if (!intent.completed) {
    let bytes: Uint8Array;
    try {
      bytes = buildPdf(responsivaBlocks(kind, intent.source, {
        issuedAt: intent.issued_at, damageNote: intent.damage_note,
      }), { title: TITLES[kind as keyof typeof TITLES] });
    } catch {
      return json({ error: "INVENTORY_UNAVAILABLE" }, 503);
    }

    const digest = sha256(bytes);
    if (bytes.length > maxPdfBytes || (intent.sha256 !== null && intent.sha256 !== digest)) {
      return json({ error: "EVIDENCE_CONFLICT" }, 409);
    }
    const archive = actor.admin.storage.from(BUCKET);
    // The reserved path is immutable. A concurrent retry may already have uploaded it.
    await archive.upload(path, bytes, { contentType: "application/pdf", upsert: false });
    const { data: stored, error: downloadError } = await archive.download(path);
    if (downloadError || !stored) return json({ error: "UPLOAD_UNAVAILABLE" }, 503);
    if (stored.size !== bytes.length || sha256(new Uint8Array(await stored.arrayBuffer())) !== digest) {
      return json({ error: "EVIDENCE_CONFLICT" }, 409);
    }
    const { data: attested, error: attestationError } = await actor.admin.rpc("inventory_responsiva_attest", {
      p_org: org, p_id: intent.id, p_sha: digest, p_size: bytes.length,
    });
    if (attestationError || attested !== true) return rpcFailure(attestationError?.code);
  }

  const { data: document, error: finalizationError } = await supabase.rpc("inventory_responsiva_finalize", {
    p_org: org, p_id: intent.id,
  });
  if (finalizationError) return rpcFailure(finalizationError.code);
  if (document?.fileId !== intent.file_id || document?.requestId !== intent.request_id ||
      !["PENDING", "COMPLETED", "CANCELLED"].includes(document?.status) || typeof document.replayed !== "boolean") {
    return json({ error: "INVENTORY_UNAVAILABLE" }, 503);
  }
  if (document.status === "PENDING") {
    const notice: ReminderRequest = {
      id: intent.request_id, organizationId: org, signerId: signer, requesterId: actor.userId,
      kind: kind === "return" || kind === "retirement" ? "ACKNOWLEDGE" : "SIGN",
      title: TITLES[kind as keyof typeof TITLES], status: "PENDING", requestedDay: todayMx(), dueOn: null,
    };
    await sendReminders(actor.admin, notice, [newRequestReminder(notice)]);
  }
  return json(document, document.replayed ? 200 : 201);
}

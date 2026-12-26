import {observeOperation} from "../../../../lib/operation-observability";
import { NextResponse } from "next/server";
import { randomUUID, createHash } from "node:crypto";
import { isSupportModule } from "../../../../lib/support-modules.mjs";
import { normalizeSupportEvidence, MAX_SUPPORT_EVIDENCE_BYTES, SUPPORT_EVIDENCE_BUCKET } from "../../../../lib/support-evidence";
import { prepareSupportEvidenceJournal } from "../../../../lib/support-evidence-journal.mjs";
export const runtime = "nodejs";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { createAdminSupabase } from "../../../../lib/admin";
import { isTrustedBrowserRequest } from "../../../../lib/security";
import { consumeRateLimit } from "../../../../lib/rate-limit";

import { boundedForm, FORM_LIMIT_BYTES } from "../../../../lib/bounded-form";
const categories = new Set([
  "cuenta","aprendizaje","facturacion","tutor_ia","certificado","privacidad","tecnico","otro",
]);

async function handlePOST(req: Request) {
  if (!isTrustedBrowserRequest(req)) {
    return new Response("Invalid request origin", { status: 403 });
  }

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url), 303);

  const rate = await consumeRateLimit(`support-ticket:${user.id}`, 5, 3600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(rate.retry_after_seconds) } }
    );
  }

  const form = await boundedForm(req, MAX_SUPPORT_EVIDENCE_BYTES + FORM_LIMIT_BYTES).catch(() => null);

  if (!form) return new Response(null, { status: 413 });
  const subject = String(form.get("subject") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  const originalQuery = String(form.get("original_query") ?? "").trim().slice(0, 500);
  const categoryRaw = String(form.get("category") ?? "otro");
  const category = categories.has(categoryRaw) ? categoryRaw : "otro";
  const affectedModule = String(form.get("affected_module") ?? "");
  const requestId = String(form.get("request_id") ?? "");
  if (requestId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)) {
    return NextResponse.json({ error: "INVALID_REQUEST_ID" }, { status: 400 });
  }
  const file = form.get("evidence");
  const hasEvidence = file instanceof File && file.size > 0;
  // Privacy/ARCO cases must never ingest screenshots or identifying documents in
  // the general support-evidence bucket. Identity verification uses a separate channel.
  if (category === "privacidad" && hasEvidence) {
    return NextResponse.redirect(new URL("/privacy-requests?error=attachments", req.url), 303);
  }
  if (hasEvidence && (file.size > MAX_SUPPORT_EVIDENCE_BYTES || !["image/jpeg","image/png","image/webp"].includes(file.type))) {
    return NextResponse.redirect(new URL("/help/tickets?created=image",req.url),303);
  }

  if (subject.length < 3 || subject.length > 180 || description.length < 10 || description.length > 8000 || !isSupportModule(affectedModule)) {
    return NextResponse.redirect(new URL("/help/tickets?created=invalid", req.url), 303);
  }

  const admin = createAdminSupabase();
  let evidenceId: string | null = null;
  let evidencePath: string | null = null;
  let imageHash: string | null = null;
  if (hasEvidence) {
    let image: Buffer;
    try { image = await normalizeSupportEvidence(new Uint8Array(await file.arrayBuffer()), file.type); }
    catch { return NextResponse.redirect(new URL("/help/tickets?created=image",req.url),303); }
    imageHash = createHash("sha256").update(image).digest("hex");
    evidenceId = randomUUID();
    evidencePath = `${user.id}/${evidenceId}.webp`;
    // The mandatory private registry is written BEFORE Storage upload.
    // This makes crashes discoverable; journal failures must never trigger uploads.
    {
      try {
        const staged = prepareSupportEvidenceJournal(user.id, evidenceId, imageHash);
        const {data:registered, error:journalError} = await admin.rpc("stage_private_ticket_evidence",{
          p_actor:staged.ownerId,p_evidence_id:staged.evidenceId,p_sha256:staged.sha256
        });
        if (journalError || registered !== staged.storagePath || registered !== evidencePath) {
          return NextResponse.json({error:"SUPPORT_EVIDENCE_JOURNAL_UNAVAILABLE"},{status:503});
        }
      } catch {
        return NextResponse.json({error:"SUPPORT_EVIDENCE_JOURNAL_UNAVAILABLE"},{status:503});
      }
    }
    // Preserve Zona's opt-in diagnostic journal separately from the required private registry.
    if (process.env.CODEZERO_ENVIRONMENT === "sandbox" &&
        process.env.GARCILOGA_SUPPORT_EVIDENCE_JOURNAL === "1") {
      try {
        const staged = prepareSupportEvidenceJournal(user.id, evidenceId, imageHash);
        const {data:registered,error:journalError}=await admin.rpc("register_support_evidence_upload",{
          p_actor:staged.ownerId,p_evidence_id:staged.evidenceId,p_sha256:staged.sha256
        });
        if(journalError||registered!==evidencePath)return NextResponse.json({error:"SUPPORT_EVIDENCE_JOURNAL_UNAVAILABLE"},{status:503});
      } catch {
        return NextResponse.json({error:"SUPPORT_EVIDENCE_JOURNAL_UNAVAILABLE"},{status:503});
      }
    }
    const {error: uploadError} = await admin.storage.from(SUPPORT_EVIDENCE_BUCKET).upload(evidencePath,image,{
      contentType:"image/webp",cacheControl:"0",upsert:false
    });
    if (uploadError) return NextResponse.redirect(new URL("/help/tickets?created=storage",req.url),303);
  }
  const requestFingerprint = createHash("sha256").update(JSON.stringify({
    subject, description, category, originalQuery, affectedModule, imageHash
  })).digest("hex");
  let ticketId: number | null = null;
  let failed = false;
  let confirmedRollback = false;
  try {
    const result = await admin.rpc("mutate_support_ticket", {
      p_actor: user.id, p_action: "create",
      p_payload: { subject, description, category, original_query: originalQuery, affected_module: affectedModule, ...(evidenceId ? {evidence_id:evidenceId} : {}), ...(requestId ? {request_id:requestId,request_fingerprint:requestFingerprint} : {}) },
    });
    ticketId = result.data;
    failed = Boolean(result.error) || !ticketId;
    // Only a PostgreSQL SQLSTATE error proves rollback; transport/PostgREST failures can be ambiguous.
    confirmedRollback = Boolean(result.error && /^(22|23|28|40|42|P0)[0-9A-Z]{3}$/.test(result.error.code ?? ""));
  } catch {
    // A lost response may follow a committed transaction. Reconcile before deleting evidence.
    failed = true;
  }
  if (failed) {
    if (evidencePath) {
      try {
        const { data: committed, error: lookupError } = await admin.from("support_tickets")
          .select("id").eq("user_id", user.id).eq("evidence_path", evidencePath).maybeSingle();
        if (lookupError) return NextResponse.json({ error: "SUPPORT_RECONCILIATION_PENDING" }, { status: 503 });
        if (committed) return NextResponse.redirect(new URL(`/help/tickets/${committed.id}?created=1`, req.url), 303);
        if (!confirmedRollback) return NextResponse.json({ error: "SUPPORT_RECONCILIATION_PENDING" }, { status: 503 });
        const { error: cleanupError } = await admin.storage.from(SUPPORT_EVIDENCE_BUCKET).remove([evidencePath]);
        if (cleanupError) return NextResponse.json({ error: "SUPPORT_CLEANUP_PENDING" }, { status: 503 });
      } catch {
        return NextResponse.json({ error: "SUPPORT_CLEANUP_PENDING" }, { status: 503 });
      }
    }
    return NextResponse.redirect(new URL("/help/tickets?created=error", req.url), 303);
  }
  if (requestId && evidencePath) {
    // An idempotent replay may return the first ticket; remove only this request's unused upload.
    try {
      const { data: saved, error: savedError } = await admin.from("support_tickets")
        .select("evidence_path").eq("id", ticketId).eq("user_id", user.id).maybeSingle();
      if (savedError || !saved) return NextResponse.json({ error: "SUPPORT_RECONCILIATION_PENDING" }, { status: 503 });
      if (saved.evidence_path !== evidencePath) {
        const { error: cleanupError } = await admin.storage.from(SUPPORT_EVIDENCE_BUCKET).remove([evidencePath]);
        if (cleanupError) return NextResponse.json({ error: "SUPPORT_CLEANUP_PENDING" }, { status: 503 });
      }
    } catch {
      return NextResponse.json({ error: "SUPPORT_CLEANUP_PENDING" }, { status: 503 });
    }
  }
  return NextResponse.redirect(new URL(`/help/tickets/${ticketId}?created=1`, req.url), 303);
}

export const POST=observeOperation("ticket",handlePOST,true);

import {
  candidateContext,
  portalData,
} from "../../../../../lib/talent/candidate/server";
import {
  CANDIDATE_BUCKET,
  MAX_DOCUMENT_BYTES,
  profileInput,
  text,
  concierge,
  latestPreferences,
  CONNECTIONS,
} from "../../../../../lib/talent/candidate/model";
import { boundedForm } from "../../../../../lib/bounded-form";
import { isOwnedCandidateDocumentPath } from "../../../../../lib/talent/candidate/private-document-policy";
import { isUuid } from "../../../../../lib/workspace-sandbox";
import { consumeRateLimit } from "../../../../../lib/rate-limit";
import { talentErrorFromDb } from "../../../../../lib/talent/core/index";

type RouteContext = { params: Promise<{ organizationId: string }> };
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}
function fail(error: unknown) {
  const code = talentErrorFromDb(error instanceof Error ? error.message : "");
  const status =
    code === "TALENT_DISABLED"
      ? 404
      : code === "TALENT_FORBIDDEN"
        ? 403
        : code === "TALENT_NOT_FOUND"
          ? 404
          : code === "TALENT_IDEMPOTENCY_CONFLICT" ||
              code === "TALENT_VERSION_CONFLICT"
            ? 409
            : 400;
  return json({ error: code }, status);
}
function checked(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}
export async function GET(req: Request, context: RouteContext) {
  try {
    const ctx = await candidateContext((await context.params).organizationId);
    const url = new URL(req.url),
      document = url.searchParams.get("document");
    if (document) {
      if (!isUuid(document) || !ctx.profile)
        return json({ error: "TALENT_NOT_FOUND" }, 404);
      const { data, error } = await ctx.db
        .from("talent_candidate_documents")
        .select("storage_path,name")
        .eq("organization_id", ctx.organizationId)
        .eq("candidate_id", ctx.profile.candidate_id)
        .eq("id", document)
        .maybeSingle();
      checked(error);
      if (!data || !isOwnedCandidateDocumentPath(data.storage_path, ctx.organizationId, ctx.user.id))
        return json({ error: "TALENT_NOT_FOUND" }, 404);
      const file = await ctx.db.storage
        .from(CANDIDATE_BUCKET)
        .download(data.storage_path);
      checked(file.error);
      return new Response(file.data, {
        headers: {
          ...headers,
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${data.name.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
        },
      });
    }
    const data = await portalData(ctx);
    if (url.searchParams.get("export") === "1")
      return new Response(JSON.stringify(data, null, 2), {
        headers: {
          ...headers,
          "Content-Type": "application/json",
          "Content-Disposition":
            'attachment; filename="garciloga-talent-data.json"',
        },
      });
    return json(data);
  } catch (error) {
    return fail(error);
  }
}
export async function POST(req: Request, context: RouteContext) {
  // Exact same-origin protection; forwarded headers are not trusted for this endpoint.
  if (![new URL(req.url).origin,process.env.NEXT_PUBLIC_APP_URL?new URL(process.env.NEXT_PUBLIC_APP_URL).origin:null].filter(Boolean).includes(req.headers.get("origin")??""))
    return json({ error: "TALENT_FORBIDDEN" }, 403);
  try {
    const ctx = await candidateContext((await context.params).organizationId);
    const rate = await consumeRateLimit(
      `talent-candidate:${ctx.user.id}`,
      40,
      60,
    );
    if (!rate.allowed) return json({ error: "RATE_LIMITED" }, 429);
    const form = await boundedForm(req, MAX_DOCUMENT_BYTES + 50000),
      op = text(form.get("operation"), 40, 1);
    const raw = form.get("payload");
    const input: Record<string, unknown> =
      typeof raw === "string" ? JSON.parse(raw) : {};
    if (!input || typeof input !== "object" || Array.isArray(input))
      throw new Error("TALENT_INVALID_INPUT");
    if (op === "enroll") {
      // El registro espontáneo del candidato no forma parte del headhunting.
      // El alta legítima se realiza únicamente al aceptar una invitación privada Talent.
      return json({ error: "TALENT_INVITATION_REQUIRED" }, 410);
    }
    if (!ctx.profile) return json({ error: "TALENT_FORBIDDEN" }, 403);
    const own = {
      organization_id: ctx.organizationId,
      candidate_id: ctx.profile.candidate_id,
    };
    if (op === "profile") {
      const profile = profileInput(input);
      const { error } = await ctx.db.rpc("talent_candidate_profile_save_v1", {
        p_org: ctx.organizationId,
        p_candidate: ctx.profile.candidate_id,
        p_name: profile.full_name,
        p_headline: profile.headline,
        p_skills: profile.skills,
        p_experience: profile.experience,
      });
      checked(error);
    } else if (op === "apply") {
      // Bolsa de trabajo retirada: ninguna postulación abierta puede iniciarse en esta API.
      // Las invitaciones individuales conservan su propio flujo privado y consentimiento.
      return json({ error: "TALENT_JOB_BOARD_REMOVED" }, 410);
    } else if (op === "withdraw") {
      if (!isUuid(String(input.id)) || !isUuid(String(input.requestId)) || !Number.isSafeInteger(input.expectedVersion) || Number(input.expectedVersion)<1) throw new Error("TALENT_INVALID_INPUT");
      const {error}=await ctx.db.rpc("talent_move_application_v1",{p_application:input.id,p_expected_version:input.expectedVersion,p_to_stage:"withdrawn",p_request_id:input.requestId});
      checked(error);
    } else if (op === "preference") {
      if (
        !["academy", "passport", "decisions", "communications"].includes(
          String(input.scope),
        ) ||
        typeof input.granted !== "boolean"
      )
        throw new Error("TALENT_INVALID_INPUT");
      const { error } = await ctx.db
        .from("talent_candidate_preferences")
        .insert({
          ...own,
          scope: input.scope,
          granted: input.granted,
          recorded_by: ctx.user.id,
        });
      checked(error);
    } else if (op === "consent") {
      if (
        ![
          "processing",
          "sharing_with_client",
          "talent_pool",
          "assessments",
          "marketing",
        ].includes(String(input.purpose)) ||
        typeof input.granted !== "boolean"
      )
        throw new Error("TALENT_INVALID_INPUT");
      const { error } = await ctx.db
        .from("talent_consents")
        .insert({
          ...own,
          purpose: input.purpose,
          granted: input.granted,
          policy_version: "candidate-v1",
          recorded_by: ctx.user.id,
        });
      checked(error);
    } else if (op === "upload") {
      const file = form.get("file");
      if (
        !(file instanceof File) ||
        file.size < 10 ||
        file.size > MAX_DOCUMENT_BYTES ||
        file.type !== "application/pdf" ||
        !["cv", "certificate", "portfolio", "work_sample"].includes(
          String(input.kind),
        )
      )
        throw new Error("TALENT_INVALID_INPUT");
      const name = text(file.name, 180, 1);
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-")
        throw new Error("TALENT_INVALID_INPUT");
      const storage_path = `${ctx.organizationId}/${ctx.user.id}/${crypto.randomUUID()}.pdf`;
      const upload = await ctx.db.storage
        .from(CANDIDATE_BUCKET)
        .upload(storage_path, bytes, {
          contentType: "application/pdf",
          upsert: false,
        });
      checked(upload.error);
      const { error } = await ctx.db
        .from("talent_candidate_documents")
        .insert({
          ...own,
          storage_path,
          name,
          kind: input.kind,
          size_bytes: file.size,
        });
      if (error) {
        await ctx.db.storage.from(CANDIDATE_BUCKET).remove([storage_path]);
        checked(error);
      }
    } else if (op === "deleteDocument") {
      if (!isUuid(String(input.id))) throw new Error("TALENT_INVALID_INPUT");
      const { data, error } = await ctx.db
        .from("talent_candidate_documents")
        .select("storage_path")
        .eq("organization_id", ctx.organizationId)
        .eq("candidate_id", ctx.profile.candidate_id)
        .eq("id", input.id)
        .maybeSingle();
      checked(error);
      if (!data || !isOwnedCandidateDocumentPath(data.storage_path, ctx.organizationId, ctx.user.id))
        throw new Error("TALENT_NOT_FOUND");
      const used = await ctx.db
        .from("talent_candidate_submissions")
        .select("id")
        .eq("organization_id", ctx.organizationId)
        .eq("document_id", input.id)
        .limit(1);
      checked(used.error);
      if (used.data?.length) throw new Error("TALENT_VERSION_CONFLICT");
      const removal = await ctx.db.storage
        .from(CANDIDATE_BUCKET)
        .remove([data.storage_path]);
      checked(removal.error);
      const deleted = await ctx.db
        .from("talent_candidate_documents")
        .delete()
        .eq("organization_id", ctx.organizationId)
        .eq("candidate_id", ctx.profile.candidate_id)
        .eq("id", input.id);
      checked(deleted.error);
    } else if (op === "submit") {
      if (
        !isUuid(String(input.task_id)) ||
        (input.document_id && !isUuid(String(input.document_id)))
      )
        throw new Error("TALENT_INVALID_INPUT");
      let document_path: string | null = null;
      if (input.document_id) {
        const document = await ctx.db
          .from("talent_candidate_documents")
          .select("storage_path")
          .eq("organization_id", ctx.organizationId)
          .eq("candidate_id", ctx.profile.candidate_id)
          .eq("id", input.document_id)
          .maybeSingle();
        checked(document.error);
        if (!document.data || !isOwnedCandidateDocumentPath(document.data.storage_path, ctx.organizationId, ctx.user.id))
          throw new Error("TALENT_NOT_FOUND");
        document_path = document.data.storage_path;
      }
      const { error } = await ctx.db
        .from("talent_candidate_submissions")
        .insert({
          ...own,
          task_id: input.task_id,
          response: text(input.response, 12000, 1),
          document_id: input.document_id || null,
          document_path,
        });
      checked(error);
    } else if (op === "message") {
      const { error } = await ctx.db
        .from("talent_candidate_messages")
        .insert({
          ...own,
          body: text(input.body, 4000, 1),
          direction: "candidate",
        });
      checked(error);
    } else if (op === "privacy") {
      if (!["erasure", "access", "rectification"].includes(String(input.kind)))
        throw new Error("TALENT_INVALID_INPUT");
      const { error } = await ctx.db
        .from("talent_candidate_privacy_requests")
        .insert({ ...own, kind: input.kind });
      checked(error);
    } else if (op === "concierge") {
      const data = await portalData(ctx);
      return json(
        concierge(
          text(input.mode, 30),
          data.vacancies.find((v) => v.vacancy_id === input.vacancy_id),
          ctx.profile.skills,
        ),
      );
    } else if (op === "connect") {
      if (!Object.hasOwn(CONNECTIONS, String(input.scope)))
        throw new Error("TALENT_INVALID_INPUT");
      const data = await portalData(ctx),
        scope = input.scope as keyof typeof CONNECTIONS;
      if (!latestPreferences(data.preferences)[scope])
        throw new Error("TALENT_FORBIDDEN");
      return json({ href: CONNECTIONS[scope].href });
    } else throw new Error("TALENT_INVALID_INPUT");
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}

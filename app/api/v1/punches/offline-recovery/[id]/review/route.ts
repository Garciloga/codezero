import { isUuid, json, readJson, ttActor } from "../../../../../../../lib/time-tracking/server";
import { validRecoveryDecision } from "../../../../../../../lib/time-tracking/offline-recovery.mjs";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const REVIEW_ERRORS: Record<string, number> = {
  FORBIDDEN: 403, SELF_REVIEW_FORBIDDEN: 403, NOT_FOUND: 404, ALREADY_REVIEWED: 409,
  INVALID_DECISION: 400, COMMENT_REQUIRED: 400,
};

/**
 * POST /api/v1/punches/offline-recovery/{id}/review — Body: { organizationId, decision: RESOLVED|DISMISSED, comment }.
 * Registra una sola vez la decisión de RR. HH. con motivo. No crea ni modifica marcas, jornadas ni nómina:
 * los ajustes que procedan (por ejemplo en el finiquito) se documentan fuera de la captura de asistencia.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return json({ error: "NOT_FOUND" }, 404);
  const body = await readJson(req, 4096);
  if (!body) return json({ error: "INVALID_JSON" }, 400);
  const invalid = validRecoveryDecision(body.decision, body.comment);
  if (invalid) return json({ error: invalid }, 400);
  const a = await ttActor(req, body.organizationId, { mutating: true, need: "admin", rate: ["tt-offline-recovery-review", 120] });
  if ("error" in a) return a.error;
  const { data, error } = await a.admin.rpc("tt_review_offline_recovery", {
    p_org: a.org, p_actor: a.userId, p_id: id, p_decision: body.decision, p_comment: String(body.comment),
  });
  if (error) {
    const known = Object.keys(REVIEW_ERRORS).find(code => String(error.message).includes(code));
    return known ? json({ error: known }, REVIEW_ERRORS[known]) : json({ error: "OFFLINE_RECOVERY_REVIEW_FAILED" }, 503);
  }
  return json(data);
}

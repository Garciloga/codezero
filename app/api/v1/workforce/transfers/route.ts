import { isUuid, json, readJson, ttActor } from "../../../../../lib/time-tracking/server";
import { transferErrorCode, validTransferRequest } from "../../../../../lib/workforce/transfers.mjs";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/workforce/transfers
 * { organizationId, action:"request", employeeIds[], toBranchId?, toDepartmentId?, kind, effectiveOn, endsOn?, reason }
 *   → responsable, administrador o gerente; queda pendiente de aprobación.
 * { organizationId, action:"decide", batchId, decision: APPROVE|REJECT|CANCEL, comment? }
 *   → responsable o administrador distinto de quien la pidió (salvo empresa con una sola persona con ese rol).
 */
export async function POST(req: Request) {
  const body = await readJson(req, 16_384);
  if (!body) return json({ error: "INVALID_JSON" }, 400);
  if (body.action === "decide") {
    const a = await ttActor(req, body.organizationId, { mutating: true, need: "admin", rate: ["tt-transfer-decide", 120] });
    if ("error" in a) return a.error;
    if (!isUuid(body.batchId) || !["APPROVE", "REJECT", "CANCEL"].includes(String(body.decision))) return json({ error: "INVALID_DECISION" }, 400);
    const comment = typeof body.comment === "string" ? body.comment.slice(0, 500) : null;
    const { data, error } = await a.admin.rpc("tt_decide_transfers", { p_org: a.org, p_actor: a.userId, p_batch: body.batchId, p_decision: body.decision, p_comment: comment });
    if (error) { const code = transferErrorCode(error.message); return json({ error: code }, code === "FAILED" ? 503 : 409); }
    return json(data);
  }
  if (body.action !== "request") return json({ error: "INVALID_ACTION" }, 400);
  const a = await ttActor(req, body.organizationId, { mutating: true, need: "manager", rate: ["tt-transfer-request", 60] });
  if ("error" in a) return a.error;
  if (!["owner", "admin", "manager"].includes(String(a.role))) return json({ error: "FORBIDDEN" }, 403);
  const input = validTransferRequest(body);
  if (!input.ok) return json({ error: input.error }, 400);
  const { data, error } = await a.admin.rpc("tt_request_transfers", {
    p_org: a.org, p_actor: a.userId, p_employees: input.employeeIds, p_to_branch: input.toBranchId, p_to_department: input.toDepartmentId,
    p_kind: input.kind, p_effective: input.effectiveOn, p_ends: input.endsOn, p_reason: input.reason,
  });
  if (error) { const code = transferErrorCode(error.message); return json({ error: code }, code === "FAILED" ? 503 : 409); }
  return json(data, 201);
}

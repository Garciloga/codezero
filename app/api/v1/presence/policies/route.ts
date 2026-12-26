import { isUuid, json, readJson, ttActor } from "../../../../../lib/time-tracking/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CODES = ["FORBIDDEN", "INVALID_SCOPE", "INVALID_TARGET", "INVALID_MODE", "TOO_MANY_BRANCHES", "BRANCHES_REQUIRED", "INVALID_BRANCH", "BRANCH_PRESENCE_NOT_CONFIGURED", "NOT_FOUND"];
const SCOPES = ["ORGANIZATION", "DEPARTMENT", "EMPLOYEE"];

/**
 * POST /api/v1/presence/policies — responsable o administrador.
 * { organizationId, action:"set", scope, targetId?, mode: REQUIRED|NOT_REQUIRED, branchIds[] }
 * { organizationId, action:"clear", scope, targetId? }
 */
export async function POST(req: Request) {
  const b = await readJson(req, 8192);
  if (!b) return json({ error: "INVALID_JSON" }, 400);
  const a = await ttActor(req, b.organizationId, { mutating: true, need: "admin", rate: ["presence-policy", 60] });
  if ("error" in a) return a.error;
  if (!SCOPES.includes(String(b.scope))) return json({ error: "INVALID_SCOPE" }, 400);
  const target = b.scope === "ORGANIZATION" ? null : b.targetId;
  if (target !== null && !isUuid(target)) return json({ error: "INVALID_TARGET" }, 400);
  let result;
  if (b.action === "clear") {
    result = await a.admin.rpc("tt_clear_presence_policy", { p_org: a.org, p_actor: a.userId, p_scope: b.scope, p_target: target });
  } else if (b.action === "set") {
    const ids = Array.isArray(b.branchIds) ? b.branchIds : [];
    if (ids.length > 50 || !ids.every(isUuid)) return json({ error: "INVALID_BRANCH" }, 400);
    if (b.mode !== "REQUIRED" && b.mode !== "NOT_REQUIRED") return json({ error: "INVALID_MODE" }, 400);
    result = await a.admin.rpc("tt_set_presence_policy", { p_org: a.org, p_actor: a.userId, p_scope: b.scope, p_target: target, p_mode: b.mode, p_branches: ids });
  } else return json({ error: "INVALID_ACTION" }, 400);
  if (result.error) {
    const code = CODES.find(c => String(result.error.message).includes(c));
    return json({ error: code ?? "PRESENCE_POLICY_SAVE_FAILED" }, code ? 409 : 503);
  }
  return json({ ok: true, policy: result.data ?? null });
}

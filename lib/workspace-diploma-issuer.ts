import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid, workspaceEnabled, workspaceSandboxEnabled } from "./workspace-sandbox.ts";

type Environment = Record<string, string | undefined>;
export type DiplomaContract = "level-number-v1" | "level-id-v2";
export type DiplomaIssueResult =
  | { status: "issued"; id: string }
  | { status: "disabled" | "invalid_input" | "unavailable" | "not_eligible" };

/** QA's verified schema takes a database ID; the deployed legacy schema takes a block number. */
export function workspaceDiplomaContract(env: Environment): DiplomaContract | null {
  if (!workspaceEnabled(env)) return null;
  if (workspaceSandboxEnabled(env)) {
    if (env.CODEZERO_SANDBOX_PROJECT_REF === "lfbviwinvgcydgcpfezp") return "level-id-v2";
    // Only isolated local fixtures may opt into a different schema contract.
    if (env.CODEZERO_SANDBOX_PROJECT_REF === "local") {
      const contract = env.CODEZERO_DIPLOMA_RPC_CONTRACT ?? "level-number-v1";
      return contract === "level-number-v1" || contract === "level-id-v2" ? contract : null;
    }
  }
  return "level-number-v1";
}

function databaseId(value: unknown): string | null {
  if (typeof value === "number" && (!Number.isSafeInteger(value) || value <= 0)) return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const text = String(value);
  return /^[1-9][0-9]{0,18}$/.test(text) && BigInt(text) <= BigInt("9223372036854775807") ? text : null;
}

/** Server-owned user/level only. Never retry a different signature after an RPC failure. */
export async function issueWorkspaceDiploma(input: {
  env: Environment;
  createClient: () => SupabaseClient;
  userId: string;
  level: number;
}): Promise<DiplomaIssueResult> {
  const contract = workspaceDiplomaContract(input.env);
  if (!contract) return { status: "disabled" };
  if (!isUuid(input.userId) || !Number.isInteger(input.level) || input.level < 1 || input.level > 15) {
    return { status: "invalid_input" };
  }
  try {
    const client = input.createClient();
    let levelId: string | null = null;
    if (contract === "level-id-v2") {
      const { data, error } = await client.from("levels").select("id,level_number")
        .eq("level_number", input.level).eq("status", "published").limit(2);
      // Block-number URLs have no course selector. Ambiguity must never pick a course arbitrarily.
      if (error || !Array.isArray(data) || data.length !== 1 || data[0].level_number !== input.level) {
        return { status: "unavailable" };
      }
      levelId = databaseId(data[0].id);
      if (!levelId) return { status: "unavailable" };
    }
    const parameters = contract === "level-id-v2"
      ? { p_user: input.userId, p_level_id: levelId! }
      : { p_user: input.userId, p_level: input.level };
    const { data, error } = await client.rpc("issue_workspace_diploma", parameters);
    if (error) {
      return { status: ["BLOCK_INCOMPLETE", "INACTIVE_LEARNER", "INVALID_BLOCK"].includes(error.message)
        ? "not_eligible" : "unavailable" };
    }
    const row = Array.isArray(data) && data.length === 1 ? data[0] : null;
    if (!row || !isUuid(row.id) || row.user_id !== input.userId || row.level_number !== input.level
      || (contract === "level-id-v2" && databaseId(row.level_id) !== levelId)) {
      return { status: "unavailable" };
    }
    return { status: "issued", id: row.id };
  } catch {
    // No provider details or learner records escape. Assessment writes already saved stay saved.
    return { status: "unavailable" };
  }
}

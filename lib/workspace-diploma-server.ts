import "server-only";
import { createAdminSupabase } from "./admin";
import { issueWorkspaceDiploma } from "./workspace-diploma-issuer";
/** Optional award side effect must never roll back an already saved assessment. */
export async function maybeIssueWorkspaceDiploma(userId: string, level: number) {
  await issueWorkspaceDiploma({ env: process.env, createClient: createAdminSupabase, userId, level });
}

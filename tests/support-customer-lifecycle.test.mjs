import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("customer state changes require session, trusted origin and rate limit", () => {
  const api = source("app/api/support/tickets/[id]/state/route.ts");
  assert.match(api, /isTrustedBrowserRequest\(req\)/);
  assert.match(api, /CODEZERO_ENVIRONMENT !== "sandbox"/);
  assert.match(api, /GARCILOGA_SUPPORT_CUSTOMER_STATE !== "1"/);
  assert.match(api, /supabase\.auth\.getUser\(\)/);
  assert.match(api, /Number\.isSafeInteger\(ticketId\)/);
  assert.match(api, /consumeRateLimit/);
  assert.match(api, /boundedForm/);
  assert.match(api, /action !== "close" && action !== "reopen"/);
  assert.match(api, /p_actor: user\.id/);
  assert.doesNotMatch(api, /form\.get\(["']user_id["']\)/);
});

test("SQL limits mutations to own active tickets and backend-only access", () => {
  const sql = source("docs/operations/drafts/garciloga-support-customer-state.DRAFT.sql");
  assert.match(sql, /DRAFT ONLY/);
  assert.match(sql, /security invoker/);
  assert.match(sql, /user_id=p_actor for update/);
  assert.match(sql, /status='active'/);
  assert.match(sql, /TICKET_NOT_FOUND/);
  assert.match(sql, /TICKET_INVALID_TRANSITION/);
  assert.match(sql, /revoke all on function[\s\S]*from public,anon,authenticated/);
  assert.match(sql, /grant execute on function[\s\S]*to service_role/);
  assert.match(sql, /support_ticket_customer_state/);
});

test("customer-facing ticket includes closing, reopening and outcome notices", () => {
  const page = source("app/help/tickets/[id]/page.tsx");
  assert.match(page, /customerStateDraftEnabled/);
  assert.match(page, /CODEZERO_ENVIRONMENT === "sandbox"/);
  assert.match(page, /GARCILOGA_SUPPORT_CUSTOMER_STATE === "1"/);
  assert.match(page, /name="action" value="close"/);
  assert.match(page, /name="action" value="reopen"/);
  assert.match(page, /ticket\.status === "closed"/);
  assert.match(page, /Cerrar caso/);
  assert.match(page, /Reabrir caso/);
  assert.match(page, /customerStateDraftEnabled && state === "closed" && ticket.status === "closed"/);
  assert.match(page, /customerStateDraftEnabled && state === "reopened" && ticket.status === "open"/);
  assert.match(page, /customerStateDraftEnabled && state === "stale"/);
  assert.match(page, /customerStateDraftEnabled && state === "error"/);
});

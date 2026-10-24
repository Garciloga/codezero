import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../../../../lib/supabase-server";
import { createAdminSupabase } from "../../../../../../lib/admin";
import { isTrustedBrowserRequest } from "../../../../../../lib/security";
import { consumeRateLimit } from "../../../../../../lib/rate-limit";
import { boundedForm, FORM_LIMIT_BYTES } from "../../../../../../lib/bounded-form";
import {uniqueTextForm} from "../../../../../../lib/text-form";

type Context = { params: Promise<{ id: string }> };

// Inert until the draft RPC passes sandbox review and is formally migrated.
// Never accept a client-supplied user ID, status, priority or tenant.
export async function POST(req: Request, { params }: Context) {
  if (process.env.CODEZERO_ENVIRONMENT !== "sandbox" ||
      process.env.GARCILOGA_SUPPORT_CUSTOMER_STATE !== "1") {
    return NextResponse.json({ error: "FEATURE_NOT_ENABLED" }, { status: 404 });
  }
  if (!isTrustedBrowserRequest(req)) {
    return NextResponse.json({ error: "INVALID_ORIGIN" }, { status: 403 });
  }
  const { id } = await params;
  const ticketId = Number(id);
  if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
    return NextResponse.json({ error: "INVALID_TICKET" }, { status: 400 });
  }
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url), 303);

  const rate = await consumeRateLimit(`support-state:${user.id}`, 10, 3600);
  if (!rate.allowed) {
    return NextResponse.json({ error: "RATE_LIMITED" }, {
      status: 429, headers: { "Retry-After": String(rate.retry_after_seconds) }
    });
  }
  const form = await boundedForm(req, FORM_LIMIT_BYTES).catch(() => null);
  if (!form) return NextResponse.json({ error: "INVALID_FORM" }, { status: 413 });
  if(!uniqueTextForm(form))return NextResponse.json({error:'AMBIGUOUS_FORM'},{status:400});
  const action = form.get("action");
  if (action !== "close" && action !== "reopen") {
    return NextResponse.json({ error: "INVALID_ACTION" }, { status: 400 });
  }
  const { error } = await createAdminSupabase().rpc("set_support_ticket_customer_state", {
    p_actor: user.id, p_ticket: ticketId, p_action: action
  });
  if (error) {
    if (error.message?.includes("TICKET_NOT_FOUND")) {
      return NextResponse.json({ error: "TICKET_NOT_FOUND" }, { status: 404 });
    }
    if (error.message?.includes("TICKET_INVALID_TRANSITION")) {
      return NextResponse.redirect(new URL(`/help/tickets/${ticketId}?state=stale`, req.url), 303);
    }
    if (error.message?.includes("FORBIDDEN")) {
      return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    }
    return NextResponse.redirect(new URL(`/help/tickets/${ticketId}?state=error`, req.url), 303);
  }
  return NextResponse.redirect(
    new URL(`/help/tickets/${ticketId}?state=${action === "close" ? "closed" : "reopened"}`, req.url),
    303
  );
}

import {observeOperation} from "../../../../../../lib/operation-observability";
import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../../../../lib/supabase-server";
import { createAdminSupabase } from "../../../../../../lib/admin";
import { isTrustedBrowserRequest } from "../../../../../../lib/security";
import { consumeRateLimit } from "../../../../../../lib/rate-limit";

import { boundedForm, FORM_LIMIT_BYTES } from "../../../../../../lib/bounded-form";
import { prepareSupportReplay } from "../../../../../../lib/support-action-idempotency.mjs";
type Context = { params: Promise<{ id: string }> };

async function handlePOST(req: Request, { params }: Context) {
  if (!isTrustedBrowserRequest(req)) {
    return new Response("Invalid request origin", { status: 403 });
  }

  const { id } = await params;
  const ticketId = Number(id);
  if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
    return NextResponse.json({ error: "INVALID_TICKET" }, { status: 400 });
  }

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url), 303);

  const rate = await consumeRateLimit(`support-reply:${user.id}`, 20, 3600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(rate.retry_after_seconds) } }
    );
  }

  const form = await boundedForm(req, FORM_LIMIT_BYTES).catch(() => null);

  if (!form) return new Response(null, { status: 413 });
  const body = String(form.get("body") ?? "").trim();
  if (body.length < 1 || body.length > 8000) {
    return NextResponse.redirect(new URL(`/help/tickets/${ticketId}?reply=invalid`, req.url), 303);
  }

  const replayEnabled = process.env.CODEZERO_ENVIRONMENT === "sandbox" &&
    process.env.GARCILOGA_SUPPORT_ACTION_IDEMPOTENCY === "1";
  const admin = createAdminSupabase();
  let result;
  if (replayEnabled) {
    let action;
    try {
      action = prepareSupportReplay("customer_reply", String(form.get("request_id") ?? ""), body);
    } catch {
      return NextResponse.json({ error: "INVALID_REQUEST_ID" }, { status: 400 });
    }
    result = await admin.rpc("submit_support_action_once", {
      p_actor: user.id, p_ticket: ticketId, p_action: action.action,
      p_request_id: action.requestId, p_payload: action.payload,
    });
  } else {
    result = await admin.rpc("mutate_support_ticket", {
      p_actor: user.id, p_action: "reply", p_ticket: ticketId, p_payload: { body },
    });
  }
  const { error } = result;
  if (error?.message.includes("REQUEST_CONFLICT")) return NextResponse.json({ error: "REQUEST_CONFLICT" }, { status: 409 });
  if (error?.message.includes("TICKET_NOT_FOUND")) return NextResponse.json({ error: "TICKET_NOT_FOUND" }, { status: 404 });
  if (error?.message.includes("FORBIDDEN")) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const outcome = error?.message.includes("TICKET_CLOSED") ? "closed" : error ? "error" : "1";
  return NextResponse.redirect(new URL(`/help/tickets/${ticketId}?reply=${outcome}`, req.url), 303);
}

export const POST=observeOperation("ticket",handlePOST,true);

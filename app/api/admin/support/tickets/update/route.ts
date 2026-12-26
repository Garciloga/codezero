import {observeOperation} from "../../../../../../lib/operation-observability";
import { NextResponse } from "next/server";
import {queueNotificationEmail} from "../../../../../../lib/notification-email-server";
import { createServerSupabase } from "../../../../../../lib/supabase-server";
import { createAdminSupabase, requireAdmin } from "../../../../../../lib/admin";
import { isTrustedBrowserRequest } from "../../../../../../lib/security";
import { consumeRateLimit } from "../../../../../../lib/rate-limit";

import { boundedForm, FORM_LIMIT_BYTES } from "../../../../../../lib/bounded-form";
const statuses = new Set(["open","in_progress","waiting_user","resolved","closed"]);
const priorities = new Set(["low","normal","high","urgent"]);

async function handlePOST(req: Request) {
  if (process.env.CODEZERO_ENVIRONMENT === "sandbox" && process.env.GARCILOGA_SUPPORT_OPERATOR_DESK === "1") {
    return NextResponse.json({ error: "USE_OPERATOR_DESK" }, { status: 409 });
  }
  if (!isTrustedBrowserRequest(req)) {
    return new Response("Invalid request origin", { status: 403 });
  }

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url), 303);

  let operatorRole:string;
  try {
    operatorRole=(await requireAdmin(user.id)).role;
  } catch {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const rate = await consumeRateLimit(`admin-support:${user.id}`, 60, 3600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(rate.retry_after_seconds) } }
    );
  }

  const form = await boundedForm(req, FORM_LIMIT_BYTES).catch(() => null);

  if (!form) return new Response(null, { status: 413 });
  const ticketId = Number(form.get("ticket_id"));
  const statusRaw = String(form.get("status") ?? "");
  const priorityRaw = String(form.get("priority") ?? "");
  const reply = String(form.get("reply") ?? "").trim();

  if ((!Number.isSafeInteger(ticketId) || ticketId <= 0) || !statuses.has(statusRaw) || !priorities.has(priorityRaw) || reply.length > 8000) {
    return NextResponse.json({ error: "INVALID_UPDATE" }, { status: 400 });
  }

  // Fail closed before using an admin RPC for confidential privacy cases.
  const admin=createAdminSupabase();
  const {data:target,error:scopeError}=await admin.from("support_tickets")
    .select("id,category").eq("id",ticketId).maybeSingle();
  if(scopeError)return NextResponse.json({error:"UNAVAILABLE"},{status:503});
  if(!target||(target.category==="privacidad"&&operatorRole!=="owner"))
    return NextResponse.json({error:"TICKET_NOT_FOUND"},{status:404});

  const { error } = await admin.rpc("mutate_support_ticket", {
    p_actor: user.id, p_action: "update", p_ticket: ticketId,
    p_payload: { status: statusRaw, priority: priorityRaw, body: reply },
  });
  if (error) return NextResponse.json({ error: "UPDATE_FAILED" }, { status: 500 });
  // Best-effort, consent-gated and sandbox-only. A successful ticket update
  // must not be rolled back because an optional email queue is unavailable.
  try {
    const {data:ticket}=await createAdminSupabase().from("support_tickets")
      .select("user_id,updated_at").eq("id",ticketId).single();
    if(ticket?.user_id&&ticket.updated_at)await queueNotificationEmail(
      ticket.user_id,"ticket","ticket:"+ticketId+":"+Date.parse(ticket.updated_at)
    );
  } catch { /* optional notification, support mutation remains authoritative */ }
  return NextResponse.redirect(new URL("/admin?ticket=updated", req.url), 303);
}

export const POST=observeOperation("ticket",handlePOST,true);

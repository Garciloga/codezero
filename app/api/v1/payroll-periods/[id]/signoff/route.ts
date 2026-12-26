import { audit, isUuid, json, readJson, sha256, ttActor } from "../../../../../../lib/time-tracking/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/v1/payroll-periods/{id}/signoff — flujo de firma del periodo.
 * Body: { organizationId, action: EMPLOYEE_SIGN|DISPUTE (empleado) | SUPERVISOR_APPROVE (supervisor, con employeeId), employeeId?, comment? }
 * La firma del empleado guarda el SHA-256 del resumen de sus cubetas del periodo: si después cambian, la firma ya no coincide.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return json({ error: "NOT_FOUND" }, 404);
  const body = await readJson(req, 8192); if (!body) return json({ error: "INVALID_JSON" }, 400);
  const a = await ttActor(req, body.organizationId, { mutating: true, need: "member", rate: ["tt-signoff", 60] }); if ("error" in a) return a.error;
  const action = body.action;
  if (action !== "EMPLOYEE_SIGN" && action !== "DISPUTE" && action !== "SUPERVISOR_APPROVE" && action !== "SUPERVISOR_REOPEN") return json({ error: "INVALID_ACTION" }, 400);
  const { data: period } = await a.admin.from("tt_payroll_periods").select("id,status").eq("organization_id", a.org).eq("id", id).maybeSingle();
  if (!period) return json({ error: "NOT_FOUND" }, 404);
  if (period.status === "LOCKED" || period.status === "EXPORTED") return json({ error: "PERIOD_LOCKED" }, 409);
  const supervisorAction=action==="SUPERVISOR_APPROVE"||action==="SUPERVISOR_REOPEN";
  const employeeId = supervisorAction ? body.employeeId : a.employeeId;
  if (supervisorAction && (!a.isManager || !isUuid(employeeId) || employeeId === a.employeeId)) return json({ error: "FORBIDDEN" }, 403);
  if (!isUuid(employeeId)) return json({ error: "NOT_AN_EMPLOYEE" }, 403);
  if (body.comment != null && (typeof body.comment !== "string" || body.comment.length > 2000)) return json({ error: "INVALID_COMMENT" }, 400);
  if(action==="SUPERVISOR_REOPEN"){
    if(typeof body.comment!=="string"||body.comment.trim().length<10||body.comment.length>500)
      return json({error:"REOPEN_REASON_REQUIRED"},400);
    const {data:result,error:reopenError}=await a.admin.rpc("tt_reopen_approved_period_for_correction",{
      p_org:a.org,p_period:id,p_employee:employeeId,p_actor:a.userId,p_reason:body.comment.trim()
    });
    if(reopenError){
      const reason=String(reopenError.message||"");
      if(reason.includes("PERIOD_LOCKED"))return json({error:"PERIOD_LOCKED"},409);
      if(reason.includes("TIMESHEET_NOT_APPROVED"))return json({error:"TIMESHEET_NOT_APPROVED"},409);
      if(reason.includes("TIMESHEET_REOPEN_FORBIDDEN")||reason.includes("TIMESHEET_SELF_REOPEN_FORBIDDEN"))
        return json({error:"FORBIDDEN"},403);
      return json({error:"TIMESHEET_REOPEN_FAILED"},503);
    }
    return json(result??{status:"REJECTED"});
  }
  const { data: cards } = await a.admin.from("tt_calculated_timecards").select("id,revision,worked_minutes,tt_timecard_pay_buckets(bucket,minutes,amount_cents)").eq("period_id", id).eq("employee_id", employeeId).order("id");
  if (!cards?.length) return json({ error: "NOTHING_TO_SIGN" }, 409);
  const summary = sha256(JSON.stringify(cards.map(c => [c.id, c.revision, ((c.tt_timecard_pay_buckets ?? []) as { bucket: string; minutes: number }[]).map(b => [b.bucket, b.minutes]).sort()])));
  const { data: cur } = await a.admin.from("tt_employee_period_signoffs").select("*").eq("period_id", id).eq("employee_id", employeeId).maybeSingle();
  if(cur?.status==="SUPERVISOR_APPROVED")
    return json({error:"TIMESHEET_APPROVED_REQUIRES_REJECTION"},409);
  if(action==="SUPERVISOR_APPROVE"&&cur?.status==="REJECTED")
    return json({error:"EMPLOYEE_REVIEW_REQUIRED"},409);
  const now = new Date().toISOString();
  let next: Record<string, unknown>;
  if (action === "EMPLOYEE_SIGN") next = { status: "EMPLOYEE_SIGNED", employee_signed_at: now, employee_signature_sha256: summary, dispute_comment: null };
  else if (action === "DISPUTE") { if (typeof body.comment !== "string" || body.comment.trim().length < 5) return json({ error: "COMMENT_REQUIRED" }, 400); next = { status: "DISPUTED", dispute_comment: body.comment }; }
  else {
    if (cur?.status === "DISPUTED") return json({ error: "EMPLOYEE_DISPUTED" }, 409);
    // Si el empleado firmó y luego cambiaron sus tarjetas, la firma ya no es válida.
    if (cur?.employee_signature_sha256 && cur.employee_signature_sha256 !== summary) return json({ error: "SIGNATURE_STALE" }, 409);
    next = { status: "SUPERVISOR_APPROVED", supervisor_id: a.userId, supervisor_approved_at: now };
  }
  const { error } = await a.admin.from("tt_employee_period_signoffs").upsert({ period_id: id, employee_id: employeeId, organization_id: a.org, ...(cur ?? {}), ...next }, { onConflict: "period_id,employee_id" });
  if (error) return json({ error: "SIGNOFF_SAVE_FAILED" }, 500);
  await audit(a.admin, { organization_id: a.org, entity: "SIGNOFF", entity_id: id, action, actor_id: a.userId, previous_value_json: cur ?? null, new_value_json: { employeeId, ...next }, comment: (body.comment as string) ?? null });
  return json({ status: next.status, summarySha256: summary });
}

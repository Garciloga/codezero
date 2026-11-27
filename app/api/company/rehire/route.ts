import { NextResponse } from "next/server";
import { createAdminSupabase } from "../../../../lib/admin";
import { boundedForm } from "../../../../lib/bounded-form";
import { companyContext } from "../../../../lib/company-server";
import { deliverCompanyInvitation } from "../../../../lib/company-invitation-delivery";
import { consumeRateLimit } from "../../../../lib/rate-limit";
import { isUuid, trustedWorkspaceMutation } from "../../../../lib/workspace-sandbox";
import { rehireErrorCode, validRehireInput } from "../../../../lib/workforce/rehire.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/company/rehire — form: organization_id, action=start|cancel.
 * start: user_id, start_date, job_title, role → invitación con permisos mínimos; el periodo nuevo
 * del expediente se abre cuando la persona acepta con su correo verificado.
 * cancel: rehire_id → revoca la invitación pendiente.
 */
export async function POST(req: Request) {
  if (!trustedWorkspaceMutation(req, process.env.NEXT_PUBLIC_APP_URL)) return new Response(null, { status: 403 });
  let form: FormData;
  try { form = await boundedForm(req, 4000); } catch { return new Response(null, { status: 400 }); }
  const org = String(form.get("organization_id") ?? "");
  if (!isUuid(org)) return new Response(null, { status: 400 });
  const session = await companyContext(org);
  if (!session?.manager) return new Response(null, { status: 403 });
  const rate = await consumeRateLimit("company-rehire:" + session.user.id, 30, 600);
  const back = (result: string) => NextResponse.redirect(new URL(`/teams/${org}/recontratacion?result=${result}`, process.env.NEXT_PUBLIC_APP_URL ?? req.url), 303);
  if (!rate.allowed) return back("rate_limited");
  const admin = createAdminSupabase();
  const action = String(form.get("action") ?? "");

  if (action === "cancel") {
    const id = String(form.get("rehire_id") ?? "");
    if (!isUuid(id)) return back("invalid");
    const { error } = await admin.rpc("company_cancel_rehire", { p_org: org, p_actor: session.user.id, p_rehire: id });
    return back(error ? rehireErrorCode(error.message) : "cancelled");
  }
  if (action !== "start") return back("invalid");
  const input = validRehireInput({
    userId: form.get("user_id"), startDate: form.get("start_date"), jobTitle: form.get("job_title"), role: form.get("role"),
  });
  if (!input.ok) return back(input.error);
  const { data, error } = await admin.rpc("company_start_rehire", {
    p_org: org, p_actor: session.user.id, p_target: input.userId, p_start: input.startDate,
    p_job_title: input.jobTitle, p_role: input.role,
  });
  if (error) return back(rehireErrorCode(error.message));
  const delivery = await deliverCompanyInvitation((data as { invitationId: string }).invitationId, session.user.id);
  return back(`started_${delivery}`);
}

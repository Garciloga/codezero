import { boundedForm } from "../../../lib/bounded-form";
import { consumeRateLimit } from "../../../lib/rate-limit";
import { workspaceUser } from "../../../lib/workspace-server";
import { trustedWorkspaceMutation, workspaceEnabled } from "../../../lib/workspace-sandbox";
import {
  CrmValidationError, crmCanWrite, crmAmountCents, crmContactEmail, crmDate, crmEnum, crmPercent, crmRating, crmEvidenceNote, crmObservedOn, crmText, crmUuid,
  CRM_ACTIVITY_KINDS, CRM_LIFECYCLES, CRM_STAGES, CRM_OPPORTUNITY_TYPES, CRM_PLAN_STATES, CRM_LEAD_STATES, CRM_MILESTONE_CODES, CRM_MILESTONE_STATES, CRM_ADOPTION_SOURCES, CRM_FEEDBACK_SOURCES,
} from "../../../lib/crm/domain";

export const runtime = "nodejs";
const CURRENCIES = ["MXN", "USD"] as const;

export async function POST(req: Request) {
  if (!workspaceEnabled()) return new Response(null, { status: 404 });
  if (!trustedWorkspaceMutation(req, process.env.NEXT_PUBLIC_APP_URL)) return new Response(null, { status: 403 });
  const session = await workspaceUser();
  if (!session || !session.user.email_confirmed_at) return new Response(null, { status: 401 });

  let form: FormData;
  try { form = await boundedForm(req, 16000); }
  catch { return new Response("Formulario demasiado grande o inválido", { status: 413 }); }

  try {
    const org = crmUuid(form.get("organization_id"), "organización")!;
    const [membership, organization] = await Promise.all([
      session.supabase.from("organization_memberships").select("role").eq("organization_id", org).eq("user_id", session.user.id).eq("active", true).maybeSingle(),
      session.supabase.from("organizations").select("id").eq("id", org).eq("active", true).maybeSingle(),
    ]);
    if (membership.error || organization.error) return new Response("No se pudo verificar el acceso", { status: 503 });
    if (!membership.data || !organization.data) return new Response(null, { status: 404 });
    if (!crmCanWrite(membership.data.role)) return new Response(null, { status: 403 });

    const rate = await consumeRateLimit("crm:" + session.user.id, 60, 600);
    if (!rate.allowed) return new Response("Límite temporal de acciones CRM", { status: 429 });

    const value = (key: string) => form.get(key);
    const accountId = () => crmUuid(value("account_id"), "cuenta")!;
    const rowId = () => crmUuid(value("id"), "registro")!;
    const action = value("action");
    const db = session.supabase;
    let error: { message: string } | null = null;
    let changed = true;

    switch (action) {

      case "record_adoption": {
        ({error} = await db.from("crm_adoption_observations").insert({
          organization_id:org, account_id:accountId(),
          adoption_percent:crmPercent(value("adoption_percent")),
          source:crmEnum(value("source"),CRM_ADOPTION_SOURCES,"origen"),
          evidence_note:crmEvidenceNote(value("evidence_note")),
          observed_on:crmObservedOn(value("observed_on"),new Date().toISOString().slice(0,10)),
          created_by:session.user.id,
        }));
        break;
      }
      case "record_feedback": {
        ({error} = await db.from("crm_customer_feedback").insert({
          organization_id:org, account_id:accountId(),
          nps_rating:crmRating(value("nps_rating")),
          source:crmEnum(value("source"),CRM_FEEDBACK_SOURCES,"origen"),
          evidence_note:crmEvidenceNote(value("evidence_note")),
          observed_on:crmObservedOn(value("observed_on"),new Date().toISOString().slice(0,10)),
          created_by:session.user.id,
        }));
        break;
      }
      case "create_lead": {
        ({ error } = await db.from("crm_leads").insert({
          organization_id: org,
          company_name: crmText(value("company_name"), 160, "empresa"),
          contact_name: crmText(value("contact_name"), 160, "persona"),
          email: crmContactEmail(value("email")),
          source: crmText(value("source") ?? "", 80, "origen", false),
          notes: crmText(value("notes") ?? "", 2000, "notas", false),
          created_by: session.user.id,
        }));
        break;
      }
      case "set_lead_status": {
        const status = crmEnum(value("status"), CRM_LEAD_STATES, "estado del lead");
        const r = await db.from("crm_leads").update({ status })
          .eq("organization_id",org).eq("id",rowId())
          .neq("status","converted").select("id").maybeSingle();
        error = r.error; changed = Boolean(r.data); break;
      }
      case "convert_lead": {
        const r = await db.rpc("crm_convert_lead",{
          p_org: org, p_lead: rowId(),
        });
        error = r.error; changed = Boolean(r.data); break;
      }
      case "create_milestone": {
        ({ error } = await db.from("crm_onboarding_milestones").insert({
          organization_id: org, account_id: accountId(),
          milestone_code: crmEnum(value("milestone_code"), CRM_MILESTONE_CODES, "hito"),
          due_on: crmDate(value("due_on"), "fecha meta"),
          notes: crmText(value("notes") ?? "", 2000, "notas", false),
          created_by: session.user.id,
        }));
        break;
      }
      case "set_milestone_status": {
        const r = await db.from("crm_onboarding_milestones").update({
          status: crmEnum(value("status"), CRM_MILESTONE_STATES, "estado del hito"),
        }).eq("organization_id",org).eq("id",rowId()).select("id").maybeSingle();
        error = r.error; changed = Boolean(r.data); break;
      }
      case "create_account": {
        ({ error } = await db.from("crm_accounts").insert({
          organization_id: org,
          name: crmText(value("name"), 160, "cuenta"),
          segment: crmText(value("segment") ?? "", 80, "segmento", false),
          lifecycle: crmEnum(value("lifecycle") ?? "prospect", CRM_LIFECYCLES, "ciclo"),
          renewal_on: crmDate(value("renewal_on"), "renovación"),
          created_by: session.user.id,
        }));
        break;
      }
      case "update_account": {
        const r = await db.from("crm_accounts").update({
          lifecycle: crmEnum(value("lifecycle"), CRM_LIFECYCLES, "ciclo"),
          renewal_on: crmDate(value("renewal_on"), "renovación"),
        }).eq("organization_id", org).eq("id", rowId()).select("id").maybeSingle();
        error = r.error; changed = Boolean(r.data); break;
      }
      case "create_contact": {
        ({ error } = await db.from("crm_contacts").insert({
          organization_id: org, account_id: accountId(),
          full_name: crmText(value("full_name"), 160, "contacto"),
          email: crmContactEmail(value("email")),
          job_title: crmText(value("job_title") ?? "", 120, "puesto", false),
          created_by: session.user.id,
        }));
        break;
      }
      case "create_opportunity": {
        ({ error } = await db.from("crm_opportunities").insert({
          organization_id: org, account_id: accountId(),
          title: crmText(value("title"), 160, "oportunidad"),
          stage: "qualification",
          opportunity_type: crmEnum(value("opportunity_type"), CRM_OPPORTUNITY_TYPES, "tipo de oportunidad"),
          amount_cents: crmAmountCents(value("amount")),
          currency: crmEnum(value("currency"), CURRENCIES, "moneda"),
          close_on: crmDate(value("close_on"), "cierre"),
          created_by: session.user.id,
        }));
        break;
      }
      case "move_opportunity": {
        const r = await db.from("crm_opportunities").update({
          stage: crmEnum(value("stage"), CRM_STAGES, "etapa"),
        }).eq("organization_id", org).eq("id", rowId()).select("id").maybeSingle();
        error = r.error; changed = Boolean(r.data); break;
      }
      case "log_activity": {
        ({ error } = await db.from("crm_activities").insert({
          organization_id: org, account_id: accountId(),
          kind: crmEnum(value("kind"), CRM_ACTIVITY_KINDS, "actividad"),
          summary: crmText(value("summary"), 2000, "resumen"),
          created_by: session.user.id,
        }));
        break;
      }
      case "create_success_plan": {
        ({ error } = await db.from("crm_success_plans").insert({
          organization_id: org, account_id: accountId(),
          title: crmText(value("title"), 160, "plan"),
          objective: crmText(value("objective"), 1200, "objetivo"),
          target_on: crmDate(value("target_on"), "meta"),
          created_by: session.user.id,
        }));
        break;
      }
      case "set_success_plan_progress": {
        const progress = crmPercent(value("progress_percent"));
        const status = crmEnum(value("status"), CRM_PLAN_STATES, "estado del plan");
        if (status === "completed" && progress !== 100) throw new CrmValidationError("Un plan completado requiere avance de 100%");
        const r = await db.from("crm_success_plans").update({
          progress_percent: progress, status,
        }).eq("organization_id", org).eq("id", rowId()).select("id").maybeSingle();
        error = r.error; changed = Boolean(r.data); break;
      }
      case "generate_playbook_tasks": {
        const r = await db.rpc("crm_generate_playbook_tasks",{
          p_org:org,p_account:accountId(),
        });
        error = r.error;
        changed = r.error===null;
        break;
      }
      case "create_task": {
        ({ error } = await db.from("crm_tasks").insert({
          organization_id: org, account_id: accountId(),
          title: crmText(value("title"), 200, "tarea"),
          due_on: crmDate(value("due_on"), "vencimiento"),
          created_by: session.user.id,
        }));
        break;
      }
      case "set_task_state": {
        const state = crmEnum(value("state"), ["open", "done"] as const, "estado");
        const r = await db.from("crm_tasks").update({ state })
          .eq("organization_id", org).eq("id", rowId()).select("id").maybeSingle();
        error = r.error; changed = Boolean(r.data); break;
      }
      default: throw new CrmValidationError("acción CRM inválida");
    }
    if (error) return new Response("No se pudo guardar el registro CRM", { status: 409 });
    if (!changed) return new Response(null, { status: 404 });
    const url = new URL("/crm", req.url);
    url.searchParams.set("organization_id", org);
    url.searchParams.set("result", "saved");
    return Response.redirect(url, 303);
  } catch (error) {
    if (error instanceof CrmValidationError) {
      return new Response(error.message, { status: 422 });
    }
    return new Response("Error al procesar la operación CRM", { status: 503 });
  }
}

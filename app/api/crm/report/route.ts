import { workspaceEnabled } from "../../../../lib/workspace-sandbox";
import { workspaceUser } from "../../../../lib/workspace-server";
import { consumeRateLimit } from "../../../../lib/rate-limit";
import { crmCanRead, crmUuid, CrmValidationError } from "../../../../lib/crm/domain";
import { crmCsv } from "../../../../lib/crm/reports";
import { crmAuditFilters } from "../../../../lib/crm/audit-filters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REPORTS = {
  accounts: ["id","name","segment","lifecycle","renewal_on","created_at"],
  leads: ["id","company_name","contact_name","email","source","status","converted_account_id","created_at"],
  contacts: ["id","account_id","full_name","email","job_title","created_at"],
  opportunities: ["id","account_id","title","stage","opportunity_type","amount_cents","currency","close_on","created_at"],
  tasks: ["id","account_id","title","state","due_on","created_at"],
  success_plans: ["id","account_id","title","objective","status","progress_percent","target_on","created_at"],
  milestones: ["id","account_id","milestone_code","status","due_on","completed_at","created_at"],
  activities: ["id","account_id","kind","summary","occurred_at","created_at"],
  // Audit exports contain no actor identity, raw change payloads, email or notes.
  audit: ["id","entity_id","entity_type","event_type","occurred_at"],
} as const;

type ReportName = keyof typeof REPORTS;
const TABLES: Record<ReportName,string> = {
  accounts:"crm_accounts",
  leads:"crm_leads",
  contacts:"crm_contacts",
  opportunities:"crm_opportunities",
  tasks:"crm_tasks",
  success_plans:"crm_success_plans",
  milestones:"crm_onboarding_milestones",
  activities:"crm_activities",
  audit:"crm_audit",
};
const PAGE_SIZE = 500;

export async function GET(req: Request) {
  if (!workspaceEnabled()) return new Response(null,{status:404});
  const session = await workspaceUser();
  if (!session || !session.user.email_confirmed_at) return new Response(null,{status:401});

  try {
    const url = new URL(req.url);
    const org = crmUuid(url.searchParams.get("organization_id"),"organización")!;
    const reportParam = url.searchParams.get("report");
    if (!reportParam || !Object.prototype.hasOwnProperty.call(REPORTS,reportParam)) {
      throw new CrmValidationError("reporte CRM inválido");
    }
    const report = reportParam as ReportName;
    const pageParam = url.searchParams.get("page") ?? "0";
    if (!/^(0|[1-9][0-9]{0,3})$/.test(pageParam)) {
      throw new CrmValidationError("página inválida");
    }
    const page = Number(pageParam);
    const [member,organization] = await Promise.all([
      session.supabase.from("organization_memberships").select("role")
        .eq("organization_id",org).eq("user_id",session.user.id).eq("active",true).maybeSingle(),
      session.supabase.from("organizations").select("id")
        .eq("id",org).eq("active",true).maybeSingle(),
    ]);
    if (member.error || organization.error) return new Response("CRM no disponible",{status:503});
    if (!member.data || !organization.data) return new Response(null,{status:404});
    if (!crmCanRead(member.data.role)) return new Response(null,{status:403});

    const rate = await consumeRateLimit("crm-export:"+session.user.id,12,600);
    if (!rate.allowed) return new Response("Demasiadas exportaciones",{status:429});
    const columns: readonly string[] = REPORTS[report];
    const from = page * PAGE_SIZE;
    // crm_audit uses occurred_at rather than created_at.
    const dateColumn = report==="audit" ? "occurred_at" : "created_at";
    let query = session.supabase.from(TABLES[report])
      .select(columns.join(","))
      .eq("organization_id",org);
    if(report==="audit") {
      const filters=crmAuditFilters({
        entity:url.searchParams.get("entity"),
        event:url.searchParams.get("event"),
        page:pageParam,
      });
      if(filters.entity!=="all")query=query.eq("entity_type",filters.entity);
      if(filters.event!=="all")query=query.eq("event_type",filters.event);
    }
    const {data,error} = await query
      .order(dateColumn,{ascending:false}).order("id",{ascending:false})
      .range(from,from+PAGE_SIZE-1);
    if (error || !data) return new Response("No se pudo generar el reporte",{status:503});

    const csv = crmCsv(columns,data as Record<string,string|number|boolean|null>[]);
    return new Response(csv,{
      status:200,
      headers:{
        "Content-Type":"text/csv; charset=utf-8",
        "Content-Disposition":`attachment; filename="crm-${report}-${page}.csv"`,
        "Cache-Control":"private, no-store, max-age=0",
        "X-Content-Type-Options":"nosniff",
      },
    });
  } catch (error) {
    if (error instanceof CrmValidationError) return new Response(error.message,{status:422});
    return new Response("No se pudo generar el reporte",{status:503});
  }
}

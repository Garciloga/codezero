import { createAdminSupabase } from "../../../../../../lib/admin";
import { companyContext } from "../../../../../../lib/company-server";
import {
  employeeCsv, employeeFilters, escapeEmployeeLike, EMPLOYEE_CSV_LIMIT, type EmployeeRow,
} from "../../../../../../lib/company-employee-roster";

export const dynamic = "force-dynamic";

export async function GET(req: Request, context: { params: Promise<{ organizationId: string }> }) {
  const { organizationId: org } = await context.params;
  const session = await companyContext(org);
  if (!session?.manager) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  const query = new URL(req.url).searchParams;
  const filters = employeeFilters({
    q: query.get("q") ?? undefined,
    role: query.get("role") ?? undefined,
    status: query.get("status") ?? undefined,
  });
  const admin = createAdminSupabase();
  let builder = admin.from("organization_memberships")
    .select("user_id,display_name,role,reports_to,job_title,active", { count: "exact" })
    .eq("organization_id", org);
  if (filters.q) builder = builder.ilike("display_name", "%" + escapeEmployeeLike(filters.q) + "%");
  if (filters.role !== "all") builder = builder.eq("role", filters.role);
  if (filters.status !== "all") builder = builder.eq("active", filters.status === "active");
  // PostgREST may cap each result page at 1,000 rows even if a larger range is requested.
  // Read in bounded pages and verify the complete count; never return a partial CSV as success.
  const pageSize = 500;
  const rows: EmployeeRow[] = [];
  let expectedCount: number | null = null;
  for (let offset = 0; offset <= EMPLOYEE_CSV_LIMIT; offset += pageSize) {
    const { data, count, error } = await builder.order("display_name").order("user_id")
      .range(offset, offset + pageSize - 1);
    if (error || count === null) return Response.json({ error: "EXPORT_UNAVAILABLE" }, { status: 503 });
    if (count > EMPLOYEE_CSV_LIMIT) return Response.json({ error: "EXPORT_TOO_LARGE", limit: EMPLOYEE_CSV_LIMIT }, { status: 413 });
    if (expectedCount === null) expectedCount = count;
    if (count !== expectedCount) return Response.json({ error: "EXPORT_CHANGED_RETRY" }, { status: 409 });
    rows.push(...((data ?? []) as EmployeeRow[]));
    if (rows.length >= count) break;
    if (!(data?.length)) return Response.json({ error: "EXPORT_INCOMPLETE" }, { status: 503 });
  }
  if (rows.length !== expectedCount) return Response.json({ error: "EXPORT_INCOMPLETE" }, { status: 503 });
  return new Response(employeeCsv(rows), { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="garciloga-empleados-' + org + '.csv"',
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}

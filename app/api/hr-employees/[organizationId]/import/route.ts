import { NextResponse } from "next/server";
import { boundedForm } from "../../../../../lib/bounded-form";
import { companyContext } from "../../../../../lib/company-server";
import { isUuid, trustedWorkspaceMutation, workspaceSandboxEnabled } from "../../../../../lib/workspace-sandbox";
import { HR_MAX_IMPORT_ROWS, HrError, previewEmployeeCsv } from "../../../../../lib/hr-employees/domain";
import { previewEmployeeXlsx } from "../../../../../lib/hr-employees/xlsx";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const pageSize = 1000;
const maxEmployees = 100000;
const maxUploadBytes = 8_500_000;
function result(payload: Record<string, unknown>, status: number) {
  return NextResponse.json(payload, { status, headers });
}
export async function POST(req: Request, {
  params,
}: { params: Promise<{ organizationId: string }> }) {
  // An explicit sandbox-only gate is required even if Auth and RLS exist.
  if (!workspaceSandboxEnabled() || process.env.GARCILOGA_HR_EMPLOYEES !== "1")
    return result({ error: "NOT_FOUND" }, 404);
  if (!trustedWorkspaceMutation(req, process.env.NEXT_PUBLIC_APP_URL))
    return result({ error: "FORBIDDEN" }, 403);
  const { organizationId } = await params;
  if (!isUuid(organizationId)) return result({ error: "INVALID_ORGANIZATION" }, 400);
  const session = await companyContext(organizationId);
  if (!session?.manager) return result({ error: "FORBIDDEN" }, 403);
  let file: File;
  try {
    const form = await boundedForm(req, maxUploadBytes);
    const input = form.get("file");
    if (!input || typeof input === "string" || typeof input.arrayBuffer !== "function" ||
      input.size > maxUploadBytes)
      return result({ error: "INVALID_FILE" }, 400);
    file = input;
  } catch (error) {
    return result({ error: error instanceof Error && error.message === "FORM_TOO_LARGE" ?
      "FILE_TOO_LARGE" : "INVALID_FILE" }, 413);
  }
  const name = file.name.toLowerCase();
  if (!name.endsWith(".csv") && !name.endsWith(".xlsx"))
    return result({ error: "UNSUPPORTED_FILE_TYPE" }, 415);

  // Check full existing roster, not just the first page. Database unique indexes
  // remain authoritative against races after this preview.
  const existing: { code: string; email: string }[] = [];
  for (let offset = 0; offset < maxEmployees; offset += pageSize) {
    const { data, error } = await session.supabase.from("hr_employee_records")
      .select("code:employee_code,email")
      .eq("organization_id", organizationId).order("id")
      .range(offset, offset + pageSize - 1);
    if (error || !data) return result({ error: "HR_DATABASE_UNAVAILABLE" }, 503);
    for (const item of data) existing.push({ code: item.code, email: item.email });
    if (data.length < pageSize) break;
    if (offset === maxEmployees - pageSize)
      return result({ error: "HR_ROSTER_TOO_LARGE" }, 413);
  }
  let incoming: ReturnType<typeof previewEmployeeCsv>;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    incoming = name.endsWith(".xlsx")
      ? previewEmployeeXlsx(bytes, existing)
      : previewEmployeeCsv(new TextDecoder("utf-8", { fatal: true }).decode(bytes), existing);
  } catch (error) {
    return result({ error: error instanceof HrError ? error.code : "HR_INVALID_IMPORT" }, 422);
  }
  if (incoming.errors.length || !incoming.valid.length || incoming.valid.length > HR_MAX_IMPORT_ROWS)
    return result({
      error: "HR_IMPORT_REQUIRES_CORRECTION",
      total: incoming.total, invalid: incoming.errors,
    }, 422);

  // One PostgreSQL RPC: record writes + audit events roll back together.
  // This endpoint never executes Auth invitations or license billing.
  const { data, error } = await session.supabase.rpc("hr_import_employees", {
    p_org: organizationId, p_rows: incoming.valid,
  });
  if (error) return result({ error: error.code === "23505" ?
    "HR_DUPLICATE_EMPLOYEE" : "HR_IMPORT_FAILED" }, error.code === "23505" ? 409 : 503);
  if (!Array.isArray(data) || data.length !== incoming.valid.length)
    return result({ error: "HR_IMPORT_CONFIRMATION_UNAVAILABLE" }, 503);
  return result({ created: data.length, ids: data, invitations: "prepared" }, 201);
}

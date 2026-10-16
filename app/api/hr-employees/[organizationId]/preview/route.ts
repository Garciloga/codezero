import { NextResponse } from "next/server";
import { boundedForm } from "../../../../../lib/bounded-form";
import { companyContext } from "../../../../../lib/company-server";
import { trustedWorkspaceMutation, workspaceSandboxEnabled, isUuid } from "../../../../../lib/workspace-sandbox";
import { previewEmployeeCsv, HrError } from "../../../../../lib/hr-employees/domain";
import { previewEmployeeXlsx } from "../../../../../lib/hr-employees/xlsx";

export const dynamic = "force-dynamic";
const MAX_FORM_BYTES = 8_500_000;
const READ_PAGE = 1000;
const MAX_EXISTING = 100000;
const privateHeaders = { "Cache-Control": "private, no-store" };
function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: privateHeaders });
}
export async function POST(req: Request, { params }: {
  params: Promise<{ organizationId: string }>;
}) {
  if (!workspaceSandboxEnabled() || process.env.GARCILOGA_HR_EMPLOYEES !== "1")
    return json({ error: "NOT_FOUND" }, 404);
  if (!trustedWorkspaceMutation(req, process.env.NEXT_PUBLIC_APP_URL))
    return json({ error: "FORBIDDEN" }, 403);
  const { organizationId } = await params;
  if (!isUuid(organizationId)) return json({ error: "INVALID_ORGANIZATION" }, 400);
  const session = await companyContext(organizationId);
  if (!session?.manager) return json({ error: "FORBIDDEN" }, 403);

  let file: File;
  try {
    const form = await boundedForm(req, MAX_FORM_BYTES);
    const uploaded = form.get("file");
    if (!uploaded || typeof uploaded === "string" ||
        typeof uploaded.arrayBuffer !== "function" || uploaded.size > MAX_FORM_BYTES)
      return json({ error: "INVALID_FILE" }, 400);
    file = uploaded;
  } catch (error) {
    return json({ error: error instanceof Error && error.message === "FORM_TOO_LARGE" ?
      "FILE_TOO_LARGE" : "INVALID_FILE" }, 413);
  }
  const filename = file.name.toLowerCase();
  if (!filename.endsWith(".csv") && !filename.endsWith(".xlsx"))
    return json({ error: "UNSUPPORTED_FILE_TYPE" }, 415);

  // Read all scoped records or fail closed; partial pagination would miss duplicates.
  const existing: { code: string; email: string }[] = [];
  for (let page = 0; page < MAX_EXISTING / READ_PAGE; page++) {
    const { data, error } = await session.supabase.from("hr_employee_records")
      .select("code:employee_code,email")
      .eq("organization_id", organizationId)
      .order("id").range(page * READ_PAGE, (page + 1) * READ_PAGE - 1);
    if (error || !data) return json({ error: "HR_DATABASE_UNAVAILABLE" }, 503);
    for (const row of data) existing.push({ code: row.code, email: row.email });
    if (data.length < READ_PAGE) break;
    if (page === MAX_EXISTING / READ_PAGE - 1)
      return json({ error: "HR_ROSTER_TOO_LARGE" }, 413);
  }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const preview = filename.endsWith(".xlsx")
      ? previewEmployeeXlsx(bytes, existing)
      : previewEmployeeCsv(new TextDecoder("utf-8", { fatal: true }).decode(bytes), existing);
    // Return counts and a small, PII-minimized sample rather than echoing
    // up to 2,000 complete personal profiles into the browser.
    // A fresh server-side validation still runs at import confirmation.
    return json({
      total: preview.total,
      validCount: preview.valid.length,
      sample: preview.valid.slice(0, 10).map(item => ({
        code: item.code, fullName: item.fullName,
      })),
      errors: preview.errors,
      canImport: preview.valid.length > 0 && preview.errors.length === 0,
    }, 200);
  } catch (error) {
    if (error instanceof HrError) return json({ error: error.code }, 422);
    return json({ error: "HR_IMPORT_INVALID" }, 422);
  }
}

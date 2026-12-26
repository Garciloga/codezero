import { NextResponse } from "next/server";
import { screeningEnabled, UUID_RE } from "../../../../../lib/screening/feature";
import { createServerSupabase } from "../../../../../lib/supabase-server";
import { renderScreeningReport } from "../../../../../lib/screening/report-pdf";
import { localeContext } from "../../../../../lib/localization/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Operators of the case or authorized client users (screening_report_download decides and audits).
export async function GET(req: Request, { params }: { params: Promise<{ reportId: string }> }) {
  const noStore = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
  if (!screeningEnabled()) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers: noStore });
  const { reportId } = await params;
  if (!UUID_RE.test(reportId ?? "")) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers: noStore });
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("screening_report_download", { p_report: reportId });
  if (error || !data) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers: noStore });
  const r = data as { snapshot: Record<string, unknown>; code: string; sha256: string; template: string; revoked: boolean };
  const { locale } = await localeContext();
  const origin = new URL(req.url).origin;
  const pdf = await renderScreeningReport(r.snapshot, { code: r.code, sha256: r.sha256, template: r.template, revoked: r.revoked, locale, verifyUrl: `${origin}/verificar-informe/${r.code}` });
  return new NextResponse(new Uint8Array(pdf), { headers: { ...noStore, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="informe-${r.code}.pdf"` } });
}

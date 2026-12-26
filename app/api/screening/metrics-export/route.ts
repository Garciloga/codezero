import { NextResponse } from "next/server";
import { screeningEnabled, UUID_RE } from "../../../../lib/screening/feature";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { renderMetricsPdf } from "../../../../lib/screening/report-pdf";
import { csvSafe } from "../../../../lib/screening/import";
import type { ScreeningMetrics } from "../../../../lib/screening/model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function flatten(m: ScreeningMetrics): [string, string][] {
  const rows: [string, string][] = [
    ["Periodo desde", String((m as unknown as { from: string }).from ?? "")], ["Periodo hasta", String((m as unknown as { to: string }).to ?? "")],
    ["Investigaciones solicitadas", String(m.requested)], ["Finalizadas", String(m.completed)], ["Pendientes", String(m.pending)],
    ["Canceladas", String(m.cancelled)], ["Atrasadas", String(m.overdue)], ["Tiempo promedio de resolución (h)", String(m.avgResolutionHours ?? "")],
    ["SLA cumplido", String(m.slaMet)], ["SLA incumplido", String(m.slaMissed)], ["Solicitudes de aclaración", String(m.clarifications)],
    ["Discrepancias agregadas", String(m.discrepantChecks)], ["Ingresos (centavos)", String(m.revenueCents ?? "")],
    ["Costos de proveedores (centavos)", String(m.providerCostCents ?? "")], ["Créditos consumidos", String(m.creditsConsumed)],
    ["Consumos sin precio", String(m.pendingPricing)],
  ];
  for (const [k, n] of Object.entries(m.byStatus)) rows.push(["Estado: " + k, String(n)]);
  for (const [k, n] of Object.entries(m.byCountry)) rows.push(["País: " + k, String(n)]);
  for (const [k, n] of Object.entries(m.byService)) rows.push(["Servicio: " + k, String(n)]);
  for (const c of m.byClient) rows.push(["Cliente: " + c.name, `${c.cases} casos · ingresos ${c.revenueCents ?? ""} · costos ${c.providerCostCents ?? ""} · créditos ${c.creditsUsed ?? 0}`]);
  for (const i of m.byInvestigator) rows.push(["Investigador: " + i.name, `${i.open} abiertos · ${i.closed} cerrados`]);
  return rows;
}

export async function GET(req: Request) {
  const noStore = { "Cache-Control": "private, no-store" };
  if (!screeningEnabled()) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers: noStore });
  const u = new URL(req.url);
  const org = u.searchParams.get("empresa") ?? "", format = u.searchParams.get("format") ?? "csv";
  const d = (k: string) => { const x = u.searchParams.get(k); return x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null; };
  if (!UUID_RE.test(org) || !["csv", "xlsx", "pdf"].includes(format)) return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400, headers: noStore });
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("screening_metrics", { p_org: org, p_from: d("desde"), p_to: d("hasta") });
  if (error || !data) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers: noStore });
  const rows = flatten(data as ScreeningMetrics);
  if (format === "csv") {
    const body = "﻿indicador,valor\n" + rows.map(([k, v]) => `"${csvSafe(k).replace(/"/g, '""')}","${csvSafe(v).replace(/"/g, '""')}"`).join("\n");
    return new NextResponse(body, { headers: { ...noStore, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="indicadores-screening.csv"' } });
  }
  if (format === "xlsx") {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Indicadores");
    ws.columns = [{ header: "Indicador", key: "k", width: 48 }, { header: "Valor", key: "v", width: 60 }];
    for (const [k, v] of rows) ws.addRow({ k: csvSafe(k), v: csvSafe(v) });
    const buf = await wb.xlsx.writeBuffer();
    return new NextResponse(new Uint8Array(buf as ArrayBuffer), { headers: { ...noStore, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="indicadores-screening.xlsx"' } });
  }
  const pdf = await renderMetricsPdf("Indicadores · Background Screening", rows);
  return new NextResponse(new Uint8Array(pdf), { headers: { ...noStore, "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="indicadores-screening.pdf"' } });
}

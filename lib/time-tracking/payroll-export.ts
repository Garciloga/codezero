/** Construcción del payload de exportación a nómina al cerrar un periodo. */
import type { PayBucket } from "./types.ts";

export type ExportRow = { employeeId: string; employeeNumber: string | null; bucket: PayBucket; minutes: number; amountCents: number | null; isRetroactive: boolean };
export type PayrollExport = {
  format: "garciloga.time-tracking.payroll.v1"; periodId: string; periodStart: string; periodEnd: string; currency: string; generatedAtUtc: string;
  employees: { employeeId: string; employeeNumber: string | null; lines: { bucket: PayBucket; hours: number; minutes: number; amountCents: number | null; retroactive: boolean }[]; totalAmountCents: number | null }[];
};

export function buildPayrollExport(meta: { periodId: string; periodStart: string; periodEnd: string; currency: string; generatedAtUtc: string }, rows: ExportRow[]): { payload: PayrollExport; csv: string } {
  const byEmp = new Map<string, { employeeNumber: string | null; lines: Map<string, { bucket: PayBucket; minutes: number; amountCents: number | null; retroactive: boolean }> }>();
  for (const r of rows) {
    const e = byEmp.get(r.employeeId) ?? { employeeNumber: r.employeeNumber, lines: new Map() };
    const k = `${r.bucket}|${r.isRetroactive}`;
    const l = e.lines.get(k) ?? { bucket: r.bucket, minutes: 0, amountCents: 0 as number | null, retroactive: r.isRetroactive };
    l.minutes += r.minutes;
    l.amountCents = l.amountCents === null || r.amountCents === null ? null : l.amountCents + r.amountCents;
    e.lines.set(k, l); byEmp.set(r.employeeId, e);
  }
  const employees = [...byEmp.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([employeeId, e]) => {
    const lines = [...e.lines.values()].sort((a, b) => a.bucket.localeCompare(b.bucket) || Number(a.retroactive) - Number(b.retroactive))
      .map(l => ({ bucket: l.bucket, minutes: l.minutes, hours: Math.round((l.minutes / 60) * 100) / 100, amountCents: l.amountCents, retroactive: l.retroactive }));
    const totalAmountCents = lines.some(l => l.amountCents === null) ? null : lines.reduce((s, l) => s + (l.amountCents as number), 0);
    return { employeeId, employeeNumber: e.employeeNumber, lines, totalAmountCents };
  });
  const esc = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"` : s; };
  const csv = ["employee_id,employee_number,bucket,minutes,hours,amount_cents,retroactive",
    ...employees.flatMap(e => e.lines.map(l => [e.employeeId, e.employeeNumber, l.bucket, l.minutes, l.hours, l.amountCents, l.retroactive].map(esc).join(",")))].join("\n");
  return { payload: { format: "garciloga.time-tracking.payroll.v1", ...meta, employees }, csv };
}

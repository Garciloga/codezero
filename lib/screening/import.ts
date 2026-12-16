/**
 * Bulk candidate import (CSV or Excel). Validates every row, detects duplicates inside the file, and
 * returns a preview. The database detects duplicates against open cases on creation.
 */
export type ImportRow = { name: string; email: string; role: string; country: string; external_ref: string; priority: string };
export type ImportIssue = { row: number; field: string; code: "required" | "invalid" | "duplicate_in_file" | "too_long" };
export type ImportPreview = { rows: ImportRow[]; issues: ImportIssue[]; total: number };

export const IMPORT_MAX_ROWS = 500;
const HEADER_ALIASES: Record<keyof ImportRow, string[]> = {
  name: ["name", "nombre", "nombre completo", "candidato", "candidate", "nome"],
  email: ["email", "correo", "correo electronico", "e-mail", "mail"],
  role: ["role", "puesto", "cargo", "position", "vacante"],
  country: ["country", "pais", "país", "pays"],
  external_ref: ["external_ref", "referencia", "folio", "id externo", "reference"],
  priority: ["priority", "prioridad", "priorite"],
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const norm = (s: string) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function mapHeaders(headers: string[]): Partial<Record<keyof ImportRow, number>> {
  const out: Partial<Record<keyof ImportRow, number>> = {};
  headers.forEach((h, i) => {
    const n = norm(h);
    for (const [key, aliases] of Object.entries(HEADER_ALIASES) as [keyof ImportRow, string[]][])
      if (out[key] === undefined && aliases.map(norm).includes(n)) out[key] = i;
  });
  return out;
}

/** Neutralizes spreadsheet formula injection when values are later exported. */
export function csvSafe(v: string): string {
  const s = String(v ?? "");
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

export function validateImport(matrix: string[][], defaultCountry = "MX"): ImportPreview {
  const [headers = [], ...body] = matrix;
  const map = mapHeaders(headers);
  const issues: ImportIssue[] = [];
  if (map.name === undefined) issues.push({ row: 1, field: "name", code: "required" });
  if (map.email === undefined) issues.push({ row: 1, field: "email", code: "required" });
  if (map.role === undefined) issues.push({ row: 1, field: "role", code: "required" });
  const rows: ImportRow[] = [];
  const seen = new Set<string>();
  const data = body.filter(r => r.some(c => String(c ?? "").trim()));
  data.slice(0, IMPORT_MAX_ROWS).forEach((r, i) => {
    const rowNo = i + 2;
    const get = (k: keyof ImportRow) => (map[k] === undefined ? "" : String(r[map[k]!] ?? "").trim());
    const row: ImportRow = {
      name: get("name"), email: get("email").toLowerCase(), role: get("role"),
      country: (get("country") || defaultCountry).toUpperCase(), external_ref: get("external_ref"), priority: (get("priority") || "normal").toLowerCase(),
    };
    let bad = false;
    if (row.name.length < 2) { issues.push({ row: rowNo, field: "name", code: "required" }); bad = true; }
    else if (row.name.length > 160) { issues.push({ row: rowNo, field: "name", code: "too_long" }); bad = true; }
    if (!EMAIL_RE.test(row.email) || row.email.length > 254) { issues.push({ row: rowNo, field: "email", code: "invalid" }); bad = true; }
    if (row.role.length < 2 || row.role.length > 160) { issues.push({ row: rowNo, field: "role", code: "required" }); bad = true; }
    if (!/^[A-Z]{2}$/.test(row.country)) { issues.push({ row: rowNo, field: "country", code: "invalid" }); bad = true; }
    if (!["low", "normal", "high", "urgent"].includes(row.priority)) { issues.push({ row: rowNo, field: "priority", code: "invalid" }); bad = true; }
    if (row.external_ref.length > 80) { issues.push({ row: rowNo, field: "external_ref", code: "too_long" }); bad = true; }
    if (seen.has(row.email)) { issues.push({ row: rowNo, field: "email", code: "duplicate_in_file" }); bad = true; }
    seen.add(row.email);
    if (!bad) rows.push(row);
  });
  if (data.length > IMPORT_MAX_ROWS) issues.push({ row: IMPORT_MAX_ROWS + 2, field: "rows", code: "too_long" });
  return { rows, issues, total: data.length };
}

export async function parseImportFile(file: { name: string; arrayBuffer(): Promise<ArrayBuffer> }): Promise<string[][]> {
  const lower = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  if (lower.endsWith(".xlsx")) {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    const out: string[][] = [];
    ws?.eachRow({ includeEmpty: false }, row => {
      const vals = (row.values as unknown[]).slice(1).map(v => {
        if (v && typeof v === "object" && "text" in (v as object)) return String((v as { text: unknown }).text ?? "");
        if (v && typeof v === "object" && "result" in (v as object)) return String((v as { result: unknown }).result ?? "");
        return v === null || v === undefined ? "" : String(v);
      });
      if (out.length <= IMPORT_MAX_ROWS + 1) out.push(vals);
    });
    return out;
  }
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    const Papa = (await import("papaparse")).default;
    const res = Papa.parse<string[]>(buf.toString("utf8").replace(/^﻿/, ""), { skipEmptyLines: true });
    return (res.data as string[][]).slice(0, IMPORT_MAX_ROWS + 2);
  }
  throw new Error("SCREENING_IMPORT_FORMAT");
}

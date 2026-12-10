/** Serialización segura de tablas para exportar (CSV con protección contra inyección de fórmulas y Excel XML). */
export type Cell = string | number | null | undefined;

const NUMERIC = /^-?\d+(\.\d+)?$/;
/** Neutraliza fórmulas (=, +, -, @) salvo en valores puramente numéricos, que no pueden ejecutarse. */
function safe(v: Cell): string {
  const s = v == null ? "" : String(v);
  return !NUMERIC.test(s) && /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  const q = (v: Cell) => { const s = safe(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "﻿" + [header, ...rows].map(r => r.map(q).join(",")).join("\r\n");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** SpreadsheetML 2003: lo abren Excel, LibreOffice y Numbers sin dependencias. */
export function toExcelXml(sheet: string, header: string[], rows: Cell[][]): string {
  const cell = (v: Cell) => (typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && NUMERIC.test(v))
    ? `<Cell><Data ss:Type="Number">${Number(v)}</Data></Cell>` : `<Cell><Data ss:Type="String">${esc(safe(v))}</Data></Cell>`;
  const row = (r: Cell[]) => `<Row>${r.map(cell).join("")}</Row>`;
  return `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>` +
    `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
    `<Worksheet ss:Name="${esc(sheet.slice(0, 31))}"><Table>${row(header)}${rows.map(row).join("")}</Table></Worksheet></Workbook>`;
}

export function exportResponse(format: string, filename: string, header: string[], rows: Cell[][]): Response {
  const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
  if (format === "xls") return new Response(toExcelXml(filename, header, rows), { headers: { ...headers,
    "Content-Type": "application/vnd.ms-excel; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}.xls"` } });
  return new Response(toCsv(header, rows), { headers: { ...headers,
    "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}.csv"` } });
}

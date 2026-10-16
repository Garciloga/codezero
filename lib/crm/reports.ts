/** Browser-safe CSV serialization for CRM exports. No database or external dependencies. */
export type CrmCsvValue = string | number | boolean | null | undefined;

/** Neutralize spreadsheet formulas, CRLF, bidi controls and invisible Unicode format characters. */
export function crmCsvCell(value: CrmCsvValue): string {
  const text = String(value ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g," ")
    .trim();
  const safe = /^[=+\-@＝＋－＠]/u.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g,'""') + '"';
}

/** Stable headers and exact allowlisted columns: callers never supply SQL or arbitrary keys. */
export function crmCsv(
  columns: readonly string[],
  records: readonly Record<string,CrmCsvValue>[]
): string {
  if (!columns.length || columns.length > 30 ||
      columns.some(column=>!/^[a-z][a-z0-9_]{0,63}$/.test(column))) {
    throw new Error("CRM_REPORT_COLUMNS_INVALID");
  }
  if (records.length > 500) throw new Error("CRM_REPORT_PAGE_TOO_LARGE");
  const line = (values:readonly CrmCsvValue[]) => values.map(crmCsvCell).join(",");
  return "\uFEFF" + [line(columns),...records.map(row=>line(columns.map(column=>row[column])))].join("\r\n") + "\r\n";
}

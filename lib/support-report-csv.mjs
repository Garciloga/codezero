/** CSV export limited to non-PII support operations data. */
const STATUSES = new Set(['open','in_progress','waiting_user','resolved','closed']);
const PRIORITIES = new Set(['low','normal','high','urgent']);
const HEADERS = Object.freeze(['ticket_id','status','priority','category','affected_module','created_at','first_response_hours','resolution_hours']);
const cleanText = (value) => {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 180).trim();
  // Spreadsheet applications can evaluate formula cells even when CSV fields are quoted.
  return /^[=+\-@]/.test(text) ? "'" + text : text;
};
const quote = (value) => '"' + cleanText(value).replace(/"/g,'""') + '"';
const hours = (first, last) => {
  const a = Date.parse(first), b = Date.parse(last);
  return Number.isFinite(a) && Number.isFinite(b) && b >= a
    ? String(Math.round((b-a)/36000)/100) : '';
};
const date = (s) => {
  if (typeof s !== 'string' || !Number.isFinite(Date.parse(s))) return '';
  return new Date(s).toISOString();
};
export function supportReportCsv(rows) {
  if (!Array.isArray(rows) || rows.length > 500) throw new TypeError('INVALID_EXPORT_ROWS');
  const out = [HEADERS.map(quote).join(',')];
  for (const row of rows) {
    if (!row || !Number.isSafeInteger(row.id) || row.id <= 0 ||
        !STATUSES.has(row.status) || !PRIORITIES.has(row.priority) || !date(row.created_at)) {
      throw new TypeError('INVALID_EXPORT_ROW');
    }
    out.push([
      row.id,row.status,row.priority,row.category??'',row.affected_module??'other',date(row.created_at),
      row.first_response_at ? hours(row.created_at,row.first_response_at) : '',
      row.resolved_at ? hours(row.created_at,row.resolved_at) : '',
    ].map(quote).join(','));
  }
  return '\ufeff' + out.join('\r\n') + '\r\n';
}

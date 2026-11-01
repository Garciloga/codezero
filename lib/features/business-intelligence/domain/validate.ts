/** Minimal dependency-free field validation for FormData / JSON inputs. */
export class ValidationError extends Error { field: string; constructor(field: string, msg = 'INVALID') { super(msg + ':' + field); this.field = field; } }
type Src = { get(k: string): unknown };
export function str(src: Src, k: string, min: number, max: number, opt = false): string {
 const v = String(src.get(k) ?? '').trim();
 if (!v && opt) return '';
 if (v.length < min || v.length > max) throw new ValidationError(k);
 return v;
}
export function num(src: Src, k: string, min: number, max: number, opt = false): number | null {
 const raw = String(src.get(k) ?? '').trim();
 if (!raw && opt) return null;
 const n = Number(raw);
 if (!Number.isFinite(n) || n < min || n > max) throw new ValidationError(k);
 return n;
}
export function oneOf<T extends string>(src: Src, k: string, allowed: readonly T[], fallback?: T): T {
 const v = String(src.get(k) ?? '').trim();
 if (!v && fallback) return fallback;
 if (!(allowed as readonly string[]).includes(v)) throw new ValidationError(k);
 return v as T;
}
export function date(src: Src, k: string, opt = false): string | null {
 const v = String(src.get(k) ?? '').trim();
 if (!v && opt) return null;
 if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw new ValidationError(k);
 return v;
}
export function uuid(src: Src, k: string, opt = false): string | null {
 const v = String(src.get(k) ?? '').trim();
 if (!v && opt) return null;
 if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) throw new ValidationError(k);
 return v.toLowerCase();
}
export function json<T>(src: Src, k: string, maxLen: number): T {
 const v = String(src.get(k) ?? '');
 if (!v || v.length > maxLen) throw new ValidationError(k);
 try { return JSON.parse(v) as T; } catch { throw new ValidationError(k); }
}
/** CSV-injection safe cell. */
export function csvCell(v: unknown): string {
 let s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
 if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
 return '"' + s.replace(/"/g, '""') + '"';
}
export function toCsv(rows: Record<string, unknown>[], cols: string[]): string {
 return [cols.map(csvCell).join(','), ...rows.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\r\n') + '\r\n';
}

/**
 * PR #220 · M7 Widget privado. El widget no comparte cookies con la WebView: usa un token propio,
 * aleatorio, de alcance mínimo (solo conteos) y caducidad ≤ 30 días. En la base solo vive su hash.
 * En pantalla bloqueada el widget no muestra nombre, organización, títulos ni calificaciones.
 */
import {createHash,randomBytes} from "node:crypto";
export const mobileWidgetEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_MOBILE_WIDGET==="1";
export const WIDGET_TOKEN_DAYS=30;
export const newWidgetToken=()=>"gw_"+randomBytes(32).toString("base64url");
export const hashWidgetToken=(token:string)=>createHash("sha256").update(token).digest("hex");
export const validWidgetToken=(v:unknown):v is string=>typeof v==="string"&&/^gw_[A-Za-z0-9_-]{43}$/.test(v);
export function bearer(header:string|null){
 const m=/^Bearer (\S+)$/.exec(header??"");return m&&validWidgetToken(m[1])?m[1]:null;
}
export type WidgetSummary={pendingAssignments:number;dueSoon:number;nextDueAt:string|null;unreadNotices:number};
/** Normalizes the SQL row; a missing or malformed row becomes zeros only when the query succeeded. */
export function widgetSummary(row:{pending_assignments?:unknown;due_soon?:unknown;next_due_at?:unknown;unread_notices?:unknown}|null|undefined):WidgetSummary{
 const n=(v:unknown)=>Number.isInteger(v)&&(v as number)>=0?v as number:0;
 const at=typeof row?.next_due_at==="string"&&Number.isFinite(Date.parse(row.next_due_at))?new Date(row.next_due_at).toISOString():null;
 return {pendingAssignments:n(row?.pending_assignments),dueSoon:n(row?.due_soon),nextDueAt:at,unreadNotices:n(row?.unread_notices)};
}

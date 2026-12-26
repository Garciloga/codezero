/** Viajes: contrato puro. Las reservaciones se capturan a mano; nada aquí compra, aparta ni consulta proveedores. */
import {parseAbsolute, parseDateTime, toZoned} from "@internationalized/date";
import {isCurrency, isoDate, line, minorToDecimal, paragraph, parseMinor, type Currency} from "../expenses/policy.ts";

export const ITEM_KINDS = ["FLIGHT", "HOTEL", "TRANSPORT", "OTHER"] as const;
export type ItemKind = typeof ITEM_KINDS[number];
export const KIND_LABEL: Record<ItemKind, string> = {FLIGHT: "Vuelo", HOTEL: "Hotel", TRANSPORT: "Transporte", OTHER: "Otro"};
export const TIME_LABEL: Record<ItemKind, [string, string]> = {FLIGHT: ["Sale", "Llega"], HOTEL: ["Llegada al hotel", "Salida del hotel"], TRANSPORT: ["Sale", "Llega"], OTHER: ["Empieza", "Termina"]};

export type TripInput = {destination: string; purpose: string; starts_on: string; ends_on: string; budget_minor: number; currency: Currency};
export function tripInput(raw: Record<string, unknown>): TripInput | {error: string} {
  const destination = line(raw.destination, 2, 120), purpose = paragraph(raw.purpose, 5, 500), from = isoDate(raw.startsOn), to = isoDate(raw.endsOn);
  if (!destination) return {error: "TRIP_DESTINATION"};
  if (!purpose) return {error: "TRIP_PURPOSE"};
  if (!from || !to || to < from || Date.parse(to) - Date.parse(from) > 365 * 86_400_000) return {error: "TRIP_DATES"};
  if (!isCurrency(raw.currency)) return {error: "EXPENSE_CURRENCY"};
  const budget = parseMinor(raw.budget, raw.currency);
  return budget === null ? {error: "TRIP_BUDGET"} : {destination, purpose, starts_on: from, ends_on: to, budget_minor: budget, currency: raw.currency};
}

export function isTimeZone(v: unknown): v is string {
  if (typeof v !== "string" || v.length < 3 || v.length > 64 || !/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(v)) return false;
  try { new Intl.DateTimeFormat("en", {timeZone: v}); return true; } catch { return false; }
}
/** Hora escrita en el lugar («2027-01-12T15:40» + zona) → instante UTC. null si no existe esa fecha u hora. */
export function localToInstant(text: unknown, zone: unknown): string | null {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text) || !isTimeZone(zone) || !isoDate(text.slice(0, 10))) return null;
  try { return toZoned(parseDateTime(text), zone).toDate().toISOString(); } catch { return null; }
}
/** Instante → «2027-01-12T15:40» en su zona, para volver a editarlo. */
export const instantToLocal = (iso: string, zone: string) => parseAbsolute(new Date(iso).toISOString(), zone).toString().slice(0, 16);

export type ItemInput = {kind: ItemKind; provider: string; confirmation_code: string | null; starts_at: string; starts_tz: string; ends_at: string | null; ends_tz: string | null; cost_minor: number | null; currency: Currency | null; note: string | null};
export function itemInput(raw: Record<string, unknown>): ItemInput | {error: string} {
  const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && !v.trim());
  if (!ITEM_KINDS.includes(raw.kind as ItemKind)) return {error: "EXPENSE_NOT_FOUND"};
  const provider = line(raw.provider, 2, 120), code = blank(raw.code) ? null : line(raw.code, 1, 60), note = blank(raw.note) ? null : paragraph(raw.note, 1, 500);
  if (!provider) return {error: "TRIP_PROVIDER"};
  if (!blank(raw.code) && !code) return {error: "TRIP_CODE"};
  if (!blank(raw.note) && !note) return {error: "EXPENSE_NOTE"};
  const start = localToInstant(raw.startsAt, raw.startsTz), end = blank(raw.endsAt) ? null : localToInstant(raw.endsAt, raw.endsTz);
  if (!start || (!blank(raw.endsAt) && !end) || (end && end < start)) return {error: "TRIP_TIMES"};
  let cost: number | null = null;
  if (!blank(raw.cost)) {
    if (!isCurrency(raw.currency)) return {error: "EXPENSE_CURRENCY"};
    cost = parseMinor(raw.cost, raw.currency, 0);
    if (cost === null) return {error: "TRIP_COST"};
  }
  return {kind: raw.kind as ItemKind, provider, confirmation_code: code, starts_at: start, starts_tz: String(raw.startsTz), ends_at: end, ends_tz: end ? String(raw.endsTz) : null, cost_minor: cost, currency: cost === null ? null : raw.currency as Currency, note};
}

export type SpendTotal = {currency: string; status: string; items: number; total_minor: string};
export type BudgetLine = {currency: string; budget: string | null; approved: string; submitted: string; pending: string; difference: string | null; over: boolean};
/** Presupuesto contra gasto. Solo la moneda del presupuesto tiene diferencia; las demás se muestran aparte, sin convertir. */
export function budgetLines(budget: {minor: number; currency: string}, totals: SpendTotal[]): BudgetLine[] {
  const sum = (c: string, statuses: string[]) => totals.filter(x => x.currency === c && statuses.includes(x.status)).reduce((n, x) => n + BigInt(x.total_minor), BigInt(0));
  return [budget.currency, ...[...new Set(totals.map(x => x.currency))].filter(c => c !== budget.currency).sort()].map(currency => {
    const approved = sum(currency, ["APPROVED"]), own = currency === budget.currency, difference = own ? BigInt(budget.minor) - approved : null;
    return {currency, budget: own ? String(budget.minor) : null, approved: String(approved), submitted: String(sum(currency, ["SUBMITTED"])), pending: String(sum(currency, ["DRAFT", "RETURNED"])),
      difference: difference === null ? null : String(difference), over: difference !== null && difference < BigInt(0)};
  });
}
export {minorToDecimal};

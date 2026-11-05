/**
 * Leave/PTO deterministic domain engine. No database calls and no binary floats in persisted units.
 * One unit = 1/10,000 of a day or hour (configured per policy).
 */
export type Portion = "FULL_DAY" | "HALF_DAY_AM" | "HALF_DAY_PM" | "HOURLY";
export type LeaveUnit = "DAYS" | "HOURS";
export type LeaveShift = { id: string; startUtc: string; endUtc: string; expectedBreakMinutes?: number };
export type Holiday = { date: string; name?: string; isMandatoryStatutory?: boolean };
export type LeaveBucket = { id: string; effectiveFrom: string; expiresAt: string | null; isClosed?: boolean; cycleLabel?: string };
export type LedgerLine = { bucketId: string; unitsDelta: number; effectiveDate: string; transactionType: string };
export type AccrualTier = { min_years: number; max_years: number; annual_entitlement: number };
export type AccrualRule = {
  frequency: "ANNUAL_ANNIVERSARY" | "ANNUAL_CALENDAR_JAN1" | "MONTHLY" | "SEMI_MONTHLY" | "BIWEEKLY" | "HOURLY_WORKED" | "NONE_UNLIMITED";
  tenure_tiers: AccrualTier[];
};
export type LeaveUnitRules = {
  tracking_unit: LeaveUnit;
  standard_hours_per_day: number;
  count_calendar_days_instead_of_workdays: boolean;
  exclude_public_holidays: boolean;
  exclude_weekly_rest_days: boolean;
  allow_half_days: boolean;
  allow_hourly_requests: boolean;
};
export type NetInput = {
  startDate: string; endDate: string; timezone: string; shifts: LeaveShift[]; holidays: Holiday[];
  settings: LeaveUnitRules;
  startDayPortion?: Portion; endDayPortion?: Portion; requestedHoursPerDay?: number | null;
};
export type NetResult = { calendarDays: number; netUnits: number; workDates: Array<{ date: string; units: number; scheduledMinutes: number }>; excluded: Array<{ date: string; reason: string }> };
export type Allocation = { bucketId: string; units: number; expiresAt: string | null };
export type ProjectedAccrual = { effectiveDate: string; units: number; cycleLabel: string; expiresAt?: string | null };

const SCALE = 10_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const unitsInt = (n: number) => {
  if (!Number.isFinite(n) || Math.abs(n) > 100_000) throw new Error("INVALID_UNITS");
  return Math.round(n * SCALE);
};
export const fromUnitsInt = (n: number) => Math.round(n) / SCALE;
function epochDay(date: string) {
  if (!ISO_DATE.test(date)) throw new Error("INVALID_DATE");
  const t = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== date) throw new Error("INVALID_DATE");
  return Math.trunc(t / 86400000);
}
function dayIso(day: number) { return new Date(day * 86400000).toISOString().slice(0, 10); }
export function datePlusMonths(date: string, months: number) {
  const [y, m, d] = date.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1 + months, 1));
  const month = start.getUTCMonth(), year = start.getUTCFullYear();
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return dayIso(Math.trunc(Date.UTC(year, month, Math.min(d, last)) / 86400000));
}
export function dateInZone(instant: string, zone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
  const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map(x => [x.type, x.value]));
  return parts.year + "-" + parts.month + "-" + parts.day;
}
function partFraction(portion: Portion, hours: number | null | undefined, availableMinutes: number, rules: LeaveUnitRules) {
  if (portion === "HALF_DAY_AM" || portion === "HALF_DAY_PM") {
    if (!rules.allow_half_days) throw new Error("HALF_DAYS_NOT_ALLOWED");
    return 0.5;
  }
  if (portion === "HOURLY") {
    if (!rules.allow_hourly_requests || !Number.isFinite(hours) || !hours || hours <= 0 || hours * 60 > availableMinutes) throw new Error("INVALID_REQUESTED_HOURS");
    return hours * 60 / availableMinutes;
  }
  return 1;
}
/** Anchor overnight shifts to their start's LOCAL date; duration comes from UTC instants (DST safe). */
export function calculateNetLeave(input: NetInput): NetResult {
  const start = epochDay(input.startDate), end = epochDay(input.endDate);
  if (end < start || end - start > 366) throw new Error("INVALID_RANGE");
  const rules = input.settings;
  if (!(rules.standard_hours_per_day > 0 && rules.standard_hours_per_day <= 24)) throw new Error("INVALID_STANDARD_HOURS");
  const shiftMinutes = new Map<string, number>();
  for (const s of input.shifts) {
    const duration = Math.round((Date.parse(s.endUtc) - Date.parse(s.startUtc)) / 60000) - (s.expectedBreakMinutes ?? 0);
    if (!(duration > 0 && duration <= 1440)) throw new Error("INVALID_SHIFT_DURATION");
    const day = dateInZone(s.startUtc, input.timezone);
    shiftMinutes.set(day, (shiftMinutes.get(day) ?? 0) + duration);
  }
  const holidays = new Set(input.holidays.map(h => h.date));
  // requestedHoursPerDay applies to each scheduled date in an hourly range,
  // never only to the first date of a multi-day request.
  const perDayHourly = input.requestedHoursPerDay != null &&
    (input.startDayPortion === "HOURLY" || input.endDayPortion === "HOURLY");
  if (perDayHourly && [input.startDayPortion,input.endDayPortion].some(x=>x === "HALF_DAY_AM" || x === "HALF_DAY_PM")) {
    throw new Error("MIXED_HOURLY_AND_HALF_DAY_RANGE");
  }
  const excluded: NetResult["excluded"] = [], workDates: NetResult["workDates"] = [];
  let sum = 0;
  for (let d = start; d <= end; d++) {
    const date = dayIso(d), min = shiftMinutes.get(date) ?? 0;
    if (rules.exclude_public_holidays && holidays.has(date)) {
      excluded.push({ date, reason: "PUBLIC_HOLIDAY" }); continue;
    }
    if (rules.exclude_weekly_rest_days && !rules.count_calendar_days_instead_of_workdays && !min) {
      excluded.push({ date, reason: "WEEKLY_REST_DAY" }); continue;
    }
    const baseMinutes = min || Math.round(rules.standard_hours_per_day * 60);
    let portion: Portion = perDayHourly ? "HOURLY" : "FULL_DAY";
    if (perDayHourly) {
      // Every working date gets the same requested hourly quantity.
    } else if (start === end) {
      const a = input.startDayPortion ?? "FULL_DAY", b = input.endDayPortion ?? "FULL_DAY";
      if (a !== "FULL_DAY" && b !== "FULL_DAY" && a !== b) throw new Error("AMBIGUOUS_SINGLE_DAY_PORTION");
      portion = a !== "FULL_DAY" ? a : b;
    } else if (d === start) portion = input.startDayPortion ?? "FULL_DAY";
    else if (d === end) portion = input.endDayPortion ?? "FULL_DAY";
    const factor = partFraction(portion, input.requestedHoursPerDay, baseMinutes, rules);
    const dayUnits = rules.tracking_unit === "HOURS" ? (baseMinutes / 60) * factor : factor;
    const int = unitsInt(dayUnits);
    if (int) { sum += int; workDates.push({ date, units: fromUnitsInt(int), scheduledMinutes: baseMinutes }); }
  }
  return { calendarDays: end - start + 1, netUnits: fromUnitsInt(sum), workDates, excluded };
}
export function balanceByBucket(buckets: LeaveBucket[], ledger: LedgerLine[], asOf: string) {
  epochDay(asOf);
  const totals = new Map<string, number>();
  for (const b of buckets) {
    if (b.isClosed || b.cycleLabel === "__SYSTEM_CLEARING__" || b.effectiveFrom > asOf || (b.expiresAt && b.expiresAt < asOf)) continue;
    totals.set(b.id, 0);
  }
  for (const entry of ledger) if (entry.effectiveDate <= asOf && totals.has(entry.bucketId)) {
    totals.set(entry.bucketId, totals.get(entry.bucketId)! + unitsInt(entry.unitsDelta));
  }
  return totals;
}
export function allocateFifo(units: number, buckets: LeaveBucket[], balances: Map<string, number>, asOf: string): { allocations: Allocation[]; shortfall: number } {
  const need = unitsInt(units);
  if (need < 0) throw new Error("NEGATIVE_REQUEST");
  const ordered = buckets.filter(b => !b.isClosed && b.cycleLabel !== "__SYSTEM_CLEARING__" && b.effectiveFrom <= asOf && (!b.expiresAt || b.expiresAt >= asOf))
    .sort((a, b) => (a.expiresAt ?? "9999-12-31").localeCompare(b.expiresAt ?? "9999-12-31") || a.effectiveFrom.localeCompare(b.effectiveFrom) || a.id.localeCompare(b.id));
  let rest = need;
  const allocations: Allocation[] = [];
  for (const b of ordered) {
    const take = Math.min(rest, Math.max(0, balances.get(b.id) ?? 0));
    if (take > 0) { allocations.push({ bucketId: b.id, units: fromUnitsInt(take), expiresAt: b.expiresAt }); rest -= take; }
    if (!rest) break;
  }
  return { allocations, shortfall: fromUnitsInt(rest) };
}
export function mxStatutoryDays(completedYears: number) {
  if (completedYears < 1) return 0;
  if (completedYears <= 5) return 10 + 2 * completedYears;
  return 22 + 2 * Math.floor((completedYears - 6) / 5);
}
function completedYears(hired: string, asOf: string) {
  const y = Number(asOf.slice(0, 4)) - Number(hired.slice(0, 4));
  return Math.max(0, y - (asOf.slice(5) < hired.slice(5) ? 1 : 0));
}
function entitlement(rule: AccrualRule, years: number, jurisdiction: string) {
  const t = rule.tenure_tiers.find(x => years >= x.min_years && years <= x.max_years);
  if (t) return t.annual_entitlement;
  if (jurisdiction === "MX_LFT" && years > 0) return mxStatutoryDays(years);
  throw new Error("MISSING_TENURE_TIER");
}
/** Simulates future entitlements, but never posts them into the immutable ledger. */
export function projectAccruals(args: { from: string; through: string; hiredOn: string; rule: AccrualRule; jurisdiction: string; knownBucketEffectiveDates?: string[]; expirationMonths?: number | null; neverExpire?: boolean }): ProjectedAccrual[] {
  const from = epochDay(args.from), through = epochDay(args.through), hire = epochDay(args.hiredOn);
  if (through < from || through - from > 3660) throw new Error("PROJECTION_HORIZON_INVALID");
  if (args.rule.frequency === "NONE_UNLIMITED") return [];
  if (args.rule.frequency === "HOURLY_WORKED") throw new Error("HOURS_WORKED_PROJECTION_REQUIRES_FORECAST");
  const out: ProjectedAccrual[] = [];
  const known = new Set(args.knownBucketEffectiveDates ?? []);
  for (let d = from + 1; d <= through; d++) {
    const date = dayIso(d), years = completedYears(args.hiredOn, date);
    if (d < hire) continue;
    let divisor = 1, due = false;
    switch (args.rule.frequency) {
      case "ANNUAL_ANNIVERSARY": due = years >= 1 && date.slice(5) === args.hiredOn.slice(5); break;
      case "ANNUAL_CALENDAR_JAN1": due = date.endsWith("-01-01") && years >= 1; break;
      case "MONTHLY": divisor = 12; due = date.endsWith("-01"); break;
      case "SEMI_MONTHLY": divisor = 24; due = date.endsWith("-01") || date.endsWith("-16"); break;
      case "BIWEEKLY": divisor = 26; due = ((d - hire) % 14) === 0; break;
    }
    if (!due || known.has(date)) continue;
    // For anniversary entitlements statutory MX accrual occurs after each completed year.
    const annual = entitlement(args.rule, Math.max(1, years), args.jurisdiction);
    const units = fromUnitsInt(unitsInt(annual / divisor));
    const expiresAt = !args.neverExpire && args.expirationMonths && Number.isInteger(args.expirationMonths) && args.expirationMonths > 0
      ? datePlusMonths(date, args.expirationMonths) : null;
    out.push({ effectiveDate: date, units, cycleLabel: "Projected " + date, expiresAt });
  }
  return out;
}
export function projectAvailableAt(args: {
  asOf: string; requestedStart: string; requiredUnits: number;
  buckets: LeaveBucket[]; ledger: LedgerLine[]; projected: ProjectedAccrual[];
  otherFutureCommittedUnits?: number;
}) {
  if (args.requestedStart < args.asOf) throw new Error("PAST_PROJECTION");
  const balances = balanceByBucket(args.buckets, args.ledger, args.requestedStart);
  const dueAccruals = args.projected.filter(p => p.effectiveDate <= args.requestedStart);
  const futureBuckets: LeaveBucket[] = dueAccruals.map((p, i) => ({
    id: "forecast:" + i, effectiveFrom: p.effectiveDate, expiresAt: p.expiresAt ?? null,
  }));
  for (const [i, p] of dueAccruals.entries()) if (!p.expiresAt || p.expiresAt >= args.requestedStart) balances.set("forecast:" + i, unitsInt(p.units));
  const all = [...args.buckets, ...futureBuckets];
  const available = fromUnitsInt([...balances.values()].reduce((sum, x) => sum + x, 0));
  const netRequired = fromUnitsInt(unitsInt(args.requiredUnits) + unitsInt(args.otherFutureCommittedUnits ?? 0));
  const fifo = allocateFifo(netRequired, all, balances, args.requestedStart);
  return { availableUnits: available, requiredUnits: netRequired, sufficient: fifo.shortfall === 0, ...fifo };
}
export function assertJurisdictionSettings(jurisdiction: string, category: string, expiresAt: string | null, isPaid: boolean) {
  if (jurisdiction === "US_CA" && isPaid && (category === "VACATION_STATUTORY" || category === "PERSONAL_PTO") && expiresAt) throw new Error("CALIFORNIA_VESTED_PTO_CANNOT_EXPIRE");
}

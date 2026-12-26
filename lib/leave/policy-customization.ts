/**
 * Validation for tenant-authored Leave / PTO policies. The jurisdiction template
 * is a minimum baseline, not a cap on employer-provided benefits.
 *
 * Never mutate an existing policy's financial history: new revisions are created
 * with a new policy ID and assigned prospectively by HR.
 */
import { mxStatutoryDays } from "./engine.ts";
import {validateCycleSetting} from "./cycles.ts";
import {findAbsencePreset} from "./absence-presets.ts";

type Objectish = Record<string, unknown>;
const obj = (v: unknown): v is Objectish => !!v && typeof v === "object" && !Array.isArray(v);
const integer = (v: unknown, min: number, max: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const amount = (v: unknown, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const flag = (v: unknown) => typeof v === "boolean";
const allowed = (v: unknown, values: readonly string[]) =>
  typeof v === "string" && values.includes(v);

export type CustomPolicyInput = {
  category: string;
  jurisdictionCode: string;
  isPaid: boolean;
  policyConfig: unknown;
};

/** API and UI should use this exact whitelist; unknown engine keys can still be preserved by DB. */
export function validateCustomLeavePolicy(input: CustomPolicyInput): string[] {
  const errors: string[] = [];
  const c = input.policyConfig;
  if (!obj(c)) return ["policyConfig:OBJECT"];
  // Catalog metadata is not an automatic grant, entitlement or approval.
  if (c.absence_type !== undefined) {
    if (!obj(c.absence_type)) errors.push("absence_type:OBJECT");
    else {
      const type = c.absence_type;
      const name = type.name;
      if (typeof name !== "string" || name.trim() !== name ||
          name.length < 3 || name.length > 150) errors.push("absence_type.name:INVALID");
      if (type.origin === "PRESET") {
        const preset = typeof type.key === "string" ? findAbsencePreset(type.key) : undefined;
        if (!preset || preset.category !== input.category) errors.push("absence_type:PRESET_CATEGORY_MISMATCH");
      } else if (type.origin === "CUSTOM") {
        if (type.key !== "custom") errors.push("absence_type:INVALID_CUSTOM_KEY");
      } else errors.push("absence_type.origin:INVALID");
    }
  }
  // Cycle configuration is future-facing metadata for historical views and preview.
  // It never grants leave on its own or replaces the statutory accrual ledger.
  if(c.allowance_cycle!==undefined){
    if(!obj(c.allowance_cycle))errors.push("allowance_cycle:OBJECT");
    else{
      const cycle=c.allowance_cycle;
      try{validateCycleSetting(cycle);}catch{errors.push("allowance_cycle:INVALID");}
      if(cycle.fixedUnits!==undefined && !amount(cycle.fixedUnits,0,100000))
        errors.push("allowance_cycle.fixedUnits:RANGE");
      if(cycle.prorationMethod!==undefined && !allowed(cycle.prorationMethod,["DAYS","MONTHS"]))
        errors.push("allowance_cycle.prorationMethod:INVALID");
      if(input.category==="VACATION_STATUTORY"&&["MX","MX_LFT"].includes(input.jurisdictionCode)
        &&(cycle.basis!=="CONTRACT"||cycle.durationMonths!==12))
        errors.push("allowance_cycle:MX_LFT_ANNIVERSARY_REQUIRED");
    }
  }
  const units = c.unit_settings, accrual = c.accrual_and_tenure;
  const carry = c.carryover_and_expiration, requests = c.request_constraints;
  const team = c.team_coverage_and_approvals, compliance = c.payroll_and_compliance;
  if (![units, accrual, carry, requests, team, compliance].every(obj)) return ["policyConfig:INCOMPLETE"];
  if (!obj(units) || !obj(accrual) || !obj(carry) || !obj(requests) || !obj(team) || !obj(compliance)) return errors;
  if (!allowed(units.tracking_unit, ["DAYS", "HOURS"])) errors.push("unit_settings.tracking_unit:ENUM");
  if (!amount(units.standard_hours_per_day, 1, 24)) errors.push("unit_settings.standard_hours_per_day:RANGE");
  for (const k of ["allow_half_days", "allow_hourly_requests", "count_calendar_days_instead_of_workdays", "exclude_public_holidays", "exclude_weekly_rest_days"]) {
    if (!flag(units[k])) errors.push(`unit_settings.${k}:BOOLEAN`);
  }
  const frequency = accrual.frequency;
  if (!allowed(frequency, ["ANNUAL_ANNIVERSARY", "ANNUAL_CALENDAR_JAN1", "MONTHLY", "SEMI_MONTHLY", "BIWEEKLY", "NONE_UNLIMITED"]))
    errors.push("accrual_and_tenure.frequency:UNSUPPORTED_OR_INVALID");
  if (!integer(accrual.waiting_period_days_from_hire, 0, 3650)) errors.push("accrual_and_tenure.waiting_period_days_from_hire:RANGE");
  if (!flag(accrual.prorate_first_year) || !flag(accrual.accrue_during_waiting_period))
    errors.push("accrual_and_tenure:BOOLEAN");
  if(input.category==="VACATION_STATUTORY" && ["MX","MX_LFT"].includes(input.jurisdictionCode) &&
    frequency!=="ANNUAL_ANNIVERSARY")
    errors.push("accrual_and_tenure:MX_LFT_ANNIVERSARY_REQUIRED");
  const tiers = accrual.tenure_tiers;
  if (!Array.isArray(tiers) || tiers.length > 100 || (frequency !== "NONE_UNLIMITED" && tiers.length === 0)) {
    errors.push("accrual_and_tenure.tenure_tiers:ARRAY");
  } else {
    let previous = -1;
    for (const [i, tier] of tiers.entries()) {
      if (!obj(tier) || !integer(tier.min_years, 0, 100) ||
        !integer(tier.max_years, 0, 100) ||
        !amount(tier.annual_entitlement, 0, 3650) ||
        Number(tier.max_years) < Number(tier.min_years) ||
        Number(tier.min_years) <= previous) {
        errors.push(`accrual_and_tenure.tenure_tiers[${i}]:INVALID`);
      } else {
        previous = Number(tier.max_years);
      }
    }
    // Mexican statutory vacation is a floor. Employers may give more, never less.
    if (input.category === "VACATION_STATUTORY" && ["MX", "MX_LFT"].includes(input.jurisdictionCode)) {
      for (let y = 1; y <= 100; y++) {
        const tier = tiers.find(t => obj(t) && Number(t.min_years) <= y && Number(t.max_years) >= y) as Objectish | undefined;
        const floor = mxStatutoryDays(y) * (units.tracking_unit === "HOURS" ? Number(units.standard_hours_per_day) : 1);
        if ((y <= 30 && !tier) || (tier && Number(tier.annual_entitlement) < floor)) {
          errors.push(`accrual_and_tenure.year_${y}:BELOW_MX_LFT`);
          break;
        }
      }
    }
  }
  for (const k of ["allow_carryover", "never_expire_accrued_balance", "allow_negative_balance"]) {
    if (!flag(carry[k])) errors.push(`carryover_and_expiration.${k}:BOOLEAN`);
  }
  if (carry.allow_negative_balance===true || Number(carry.max_negative_units)>0)
    errors.push("carryover_and_expiration:NEGATIVE_LEDGER_NOT_ENABLED");
  if (!amount(carry.max_carryover_units, 0, 3650) ||
    !integer(carry.expire_statutory_after_months, 0, 240) ||
    !amount(carry.max_negative_units, 0, 365)) errors.push("carryover_and_expiration:RANGE");
  if (input.jurisdictionCode === "US_CA" && input.isPaid &&
    ["VACATION_STATUTORY", "PERSONAL_PTO"].includes(input.category) &&
    carry.never_expire_accrued_balance !== true)
    errors.push("carryover_and_expiration:CA_NO_EXPIRY_REQUIRED");
  for (const k of ["min_advance_notice_days", "min_advance_notice_for_long_leave_days",
    "long_leave_threshold_days", "min_consecutive_days_per_request",
    "max_consecutive_days_per_request"]) {
    if (!integer(requests[k], 0, 366)) errors.push(`request_constraints.${k}:RANGE`);
  }
  if (Number(requests.max_consecutive_days_per_request) < Number(requests.min_consecutive_days_per_request))
    errors.push("request_constraints:MIN_EXCEEDS_MAX");
  if (!flag(requests.require_attachment)) errors.push("request_constraints.require_attachment:BOOLEAN");
  if (!Array.isArray(requests.blackout_periods) || requests.blackout_periods.length > 50 ||
    requests.blackout_periods.some(p => !obj(p) || typeof p.start_date !== "string" || typeof p.end_date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(p.start_date) || !/^\d{4}-\d{2}-\d{2}$/.test(p.end_date) ||
      p.start_date > p.end_date)) errors.push("request_constraints.blackout_periods:INVALID");
  if (!integer(team.max_concurrent_absent_pct_in_dept, 0, 100) ||
    !integer(team.max_concurrent_absent_same_role, 0, 10000) ||
    !integer(team.auto_escalate_after_hours, 0, 8760) ||
    !flag(team.require_delegate_assignment_for_managers) ||
    !Array.isArray(team.approval_chain) || team.approval_chain.length < 1 ||
    team.approval_chain.length > 5 ||
    team.approval_chain.some(v => !allowed(v, ["DIRECT_MANAGER", "HR_ADMIN", "HR_ADMIN_IF_LONG_LEAVE"])))
    errors.push("team_coverage_and_approvals:INVALID");
  if (!flag(compliance.block_clock_in_during_leave))
    errors.push("payroll_and_compliance.block_clock_in_during_leave:BOOLEAN");
  if (input.category === "UNPAID_LEAVE" && input.isPaid)
    errors.push("isPaid:UNPAID_MUST_BE_FALSE");
  return errors;
}

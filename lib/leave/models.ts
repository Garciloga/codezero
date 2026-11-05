/**
 * Row models for Garciloga's existing Supabase/PostgREST data layer.
 * The repository intentionally has no Prisma/Drizzle ORM; introducing one solely
 * for Leave would create a competing source of database schema truth.
 * These interfaces correspond to the requested six PostgreSQL DDL tables.
 *
 * NUMERIC(8,4) is represented as a string at the persistence boundary:
 * JSON floats are not accepted as authoritative ledger amounts.
 */
export const LEAVE_CATEGORIES = [
  "VACATION_STATUTORY","PERSONAL_PTO","SICK_LEAVE_COMPANY","SICK_LEAVE_SOCIAL_SECURITY",
  "MATERNITY_PATERNITY","BEREAVEMENT","UNPAID_LEAVE","COMP_TIME_USED","JURY_DUTY_CIVIC"
] as const;
export const ACCRUAL_FREQUENCIES = [
  "ANNUAL_ANNIVERSARY","ANNUAL_CALENDAR_JAN1","MONTHLY","SEMI_MONTHLY",
  "BIWEEKLY","HOURLY_WORKED","NONE_UNLIMITED"
] as const;
export const LEDGER_TX_TYPES = [
  "ACCRUAL_GRANT","CARRYOVER_IN","TAKEN_DEDUCTION","PENDING_HOLD",
  "HOLD_RELEASED","EXPIRATION_FORFEIT","MANUAL_ADJUSTMENT",
  "PAYOUT_ENCASHMENT","SICK_LEAVE_INTERRUPTION_REFUND"
] as const;
export const LEAVE_STATUSES = [
  "DRAFT","PENDING_APPROVAL","APPROVED","REJECTED","CANCELLED","INTERRUPTED_BY_SICK_LEAVE"
] as const;
export const DAY_PORTIONS = ["FULL_DAY","HALF_DAY_AM","HALF_DAY_PM","HOURLY"] as const;

export type LeaveCategory = (typeof LEAVE_CATEGORIES)[number];
export type AccrualFrequency = (typeof ACCRUAL_FREQUENCIES)[number];
export type LedgerTransactionType = (typeof LEDGER_TX_TYPES)[number];
export type LeaveRequestStatus = (typeof LEAVE_STATUSES)[number];
export type DayPortionType = (typeof DAY_PORTIONS)[number];
export type DbNumeric = string;
export type Uuid = string;
export type IsoDate = string;
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export interface HolidayCalendarRow {
  id:Uuid; tenant_id:Uuid; name:string; country_code:string; region_code:string|null;
  holidays:JsonValue; created_at:string;
}
export interface TimeOffPolicyRow {
  id:Uuid; tenant_id:Uuid; name:string; category:LeaveCategory; jurisdiction_code:string;
  is_paid:boolean; is_active:boolean; policy_config:JsonValue; created_at:string; updated_at:string;
}
export interface EmployeeAccrualBucketRow {
  id:Uuid; tenant_id:Uuid; employee_id:Uuid; policy_id:Uuid; cycle_label:string;
  granted_units:DbNumeric; used_units:DbNumeric; pending_reserved_units:DbNumeric;
  forfeited_units:DbNumeric; effective_from:IsoDate; expires_at:IsoDate|null;
  is_closed:boolean; created_at:string;
}
export interface LeaveRequestRow {
  id:Uuid; tenant_id:Uuid; employee_id:Uuid; policy_id:Uuid; start_date:IsoDate;
  end_date:IsoDate; start_day_portion:DayPortionType; end_day_portion:DayPortionType;
  requested_hours_per_day:DbNumeric|null; total_calendar_days:number;
  net_deductible_units:DbNumeric; excluded_dates_breakdown:JsonValue;
  status:LeaveRequestStatus; employee_reason:string|null; attachment_url:string|null;
  social_security_certificate_folio:string|null; delegate_employee_id:Uuid|null;
  team_concurrency_warning_triggered:boolean; approved_by_actor_id:Uuid|null;
  approved_at:string|null; rejection_or_cancellation_reason:string|null;
  created_at:string; updated_at:string;
}
export interface LeaveLedgerEntryRow {
  id:Uuid; tenant_id:Uuid; employee_id:Uuid; policy_id:Uuid;
  bucket_id:Uuid; leave_request_id:Uuid|null; transaction_type:LedgerTransactionType;
  units_delta:DbNumeric; balance_after_tx:DbNumeric; effective_date:IsoDate;
  description:string; created_by_actor_id:Uuid; created_at:string;
}
/** Companion tables: double-entry journal grouping and account assignments. */
export interface LeaveJournalRow {
  id:Uuid; tenant_id:Uuid; employee_id:Uuid; policy_id:Uuid;
  idempotency_key:Uuid; posting_fingerprint:string;
  created_by_actor_id:Uuid; created_at:string;
}
export type LedgerAccount = "AVAILABLE" | "RESERVED" | "GRANT_SOURCE" | "CONSUMED" | "FORFEITED" | "PAYOUT";
export interface LeaveJournalPostingRow {
  journal_id:Uuid; ledger_entry_id:Uuid; ledger_account:LedgerAccount;
}
export type LeaveBucketInsert = Pick<EmployeeAccrualBucketRow,
 "tenant_id"|"employee_id"|"policy_id"|"cycle_label"|"effective_from"|"expires_at">;
export type LeaveRequestInsert = Pick<LeaveRequestRow,
 "tenant_id"|"employee_id"|"policy_id"|"start_date"|"end_date"|"start_day_portion"|
 "end_day_portion"|"requested_hours_per_day"|"total_calendar_days"|
 "net_deductible_units"|"excluded_dates_breakdown"> &
 Partial<Pick<LeaveRequestRow,"employee_reason"|"attachment_url"|
 "social_security_certificate_folio"|"delegate_employee_id">>;

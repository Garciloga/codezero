CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TYPE leave_category AS ENUM (
    'VACATION_STATUTORY', 'PERSONAL_PTO', 'SICK_LEAVE_COMPANY',
    'SICK_LEAVE_SOCIAL_SECURITY', 'MATERNITY_PATERNITY', 'BEREAVEMENT',
    'UNPAID_LEAVE', 'COMP_TIME_USED', 'JURY_DUTY_CIVIC'
);
CREATE TYPE accrual_frequency AS ENUM ('ANNUAL_ANNIVERSARY', 'ANNUAL_CALENDAR_JAN1', 'MONTHLY', 'SEMI_MONTHLY', 'BIWEEKLY', 'HOURLY_WORKED', 'NONE_UNLIMITED');
CREATE TYPE ledger_tx_type AS ENUM (
    'ACCRUAL_GRANT', 'CARRYOVER_IN', 'TAKEN_DEDUCTION', 'PENDING_HOLD',
    'HOLD_RELEASED', 'EXPIRATION_FORFEIT', 'MANUAL_ADJUSTMENT',
    'PAYOUT_ENCASHMENT', 'SICK_LEAVE_INTERRUPTION_REFUND'
);
CREATE TYPE leave_request_status AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'INTERRUPTED_BY_SICK_LEAVE');
CREATE TYPE day_portion_type AS ENUM ('FULL_DAY', 'HALF_DAY_AM', 'HALF_DAY_PM', 'HOURLY');

CREATE TABLE holiday_calendars (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    name VARCHAR(120) NOT NULL,
    country_code CHAR(2) NOT NULL,
    region_code VARCHAR(20),
    holidays JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE time_off_policies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    name VARCHAR(150) NOT NULL,
    category leave_category NOT NULL,
    jurisdiction_code VARCHAR(15) NOT NULL,
    is_paid BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    policy_config JSONB NOT NULL DEFAULT '{
        "unit_settings": {
            "tracking_unit": "DAYS",
            "allow_half_days": true,
            "allow_hourly_requests": false,
            "standard_hours_per_day": 8.0,
            "count_calendar_days_instead_of_workdays": false,
            "exclude_public_holidays": true,
            "exclude_weekly_rest_days": true
        },
        "accrual_and_tenure": {
            "frequency": "ANNUAL_ANNIVERSARY",
            "prorate_first_year": true,
            "waiting_period_days_from_hire": 180,
            "accrue_during_waiting_period": true,
            "tenure_tiers": [
                {"min_years": 1, "max_years": 1, "annual_entitlement": 12.0},
                {"min_years": 2, "max_years": 2, "annual_entitlement": 14.0},
                {"min_years": 3, "max_years": 3, "annual_entitlement": 16.0},
                {"min_years": 4, "max_years": 4, "annual_entitlement": 18.0},
                {"min_years": 5, "max_years": 5, "annual_entitlement": 20.0},
                {"min_years": 6, "max_years": 10, "annual_entitlement": 22.0},
                {"min_years": 11, "max_years": 15, "annual_entitlement": 24.0},
                {"min_years": 16, "max_years": 20, "annual_entitlement": 26.0}
            ]
        },
        "carryover_and_expiration": {
            "allow_carryover": true,
            "max_carryover_units": 6.0,
            "expire_statutory_after_months": 18,
            "never_expire_accrued_balance": false,
            "allow_negative_balance": false,
            "max_negative_units": 0.0
        },
        "request_constraints": {
            "min_advance_notice_days": 7,
            "min_advance_notice_for_long_leave_days": 15,
            "long_leave_threshold_days": 5,
            "min_consecutive_days_per_request": 1,
            "max_consecutive_days_per_request": 20,
            "require_attachment": false,
            "require_attachment_after_consecutive_days": 3,
            "blackout_periods": [
                {"start_date": "2026-12-15", "end_date": "2026-12-24", "reason": "Cierre Operativo Anual"}
            ]
        },
        "team_coverage_and_approvals": {
            "max_concurrent_absent_pct_in_dept": 20.0,
            "max_concurrent_absent_same_role": 2,
            "require_delegate_assignment_for_managers": true,
            "approval_chain": ["DIRECT_MANAGER", "HR_ADMIN_IF_LONG_LEAVE"],
            "auto_escalate_after_hours": 48
        },
        "payroll_and_compliance": {
            "vacation_premium_pct": 25.0,
            "vacation_premium_payout_mode": "ON_ANNIVERSARY",
            "block_clock_in_during_leave": true,
            "social_security_subsidy": {
                "enabled": false,
                "unpaid_waiting_days": 3,
                "company_tops_up_waiting_days_pct": 100.0,
                "agency_subsidy_pct_from_day_4": 60.0
            }
        }
    }'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE employee_accrual_buckets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    employee_id UUID NOT NULL,
    policy_id UUID NOT NULL REFERENCES time_off_policies(id),
    cycle_label VARCHAR(50) NOT NULL,
    granted_units NUMERIC(8, 4) NOT NULL DEFAULT 0,
    used_units NUMERIC(8, 4) NOT NULL DEFAULT 0,
    pending_reserved_units NUMERIC(8, 4) NOT NULL DEFAULT 0,
    forfeited_units NUMERIC(8, 4) NOT NULL DEFAULT 0,
    effective_from DATE NOT NULL,
    expires_at DATE,
    is_closed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE leave_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    employee_id UUID NOT NULL,
    policy_id UUID NOT NULL REFERENCES time_off_policies(id),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    start_day_portion day_portion_type NOT NULL DEFAULT 'FULL_DAY',
    end_day_portion day_portion_type NOT NULL DEFAULT 'FULL_DAY',
    requested_hours_per_day NUMERIC(5, 2),
    total_calendar_days INT NOT NULL,
    net_deductible_units NUMERIC(8, 4) NOT NULL,
    excluded_dates_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,
    status leave_request_status NOT NULL DEFAULT 'PENDING_APPROVAL',
    employee_Reason TEXT,
    attachment_url TEXT,
    social_security_certificate_folio VARCHAR(64),
    delegate_employee_id UUID,
    team_concurrency_warning_triggered BOOLEAN NOT NULL DEFAULT FALSE,
    approved_by_actor_id UUID,
    approved_at TIMESTAMPTZ,
    rejection_or_cancellation_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE leave_ledger_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL,
    employee_id UUID NOT NULL,
    policy_id UUID NOT NULL REFERENCES time_off_policies(id),
    bucket_id UUID NOT NULL REFERENCES employee_accrual_buckets(id),
    leave_request_id UUID REFERENCES leave_requests(id),
    transaction_type ledger_tx_type NOT NULL,
    units_delta NUMERIC(8, 4) NOT NULL,
    balance_after_tx NUMERIC(8, 4) NOT NULL,
    effective_date DATE NOT NULL,
    description TEXT NOT NULL,
    created_by_actor_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_buckets_fifo ON employee_accrual_buckets (tenant_id, employee_id, policy_id, expires_at ASC NULLS LAST) WHERE is_closed = FALSE;
CREATE INDEX idx_leave_requests_overlap ON leave_requests (tenant_id, employee_id, start_date, end_date) WHERE status IN ('PENDING_APPROVAL', 'APPROVED');
CREATE INDEX idx_ledger_audit ON leave_ledger_entries (tenant_id, employee_id, policy_id, created_at DESC);

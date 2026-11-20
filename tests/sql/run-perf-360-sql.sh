#!/usr/bin/env bash
# Runs perf 360 migrations + SQL tests in a THROWAWAY local Postgres 16 (never remote).
set -euo pipefail
D=${PGTEST_DIR:-/var/tmp/pg360}; B=/usr/lib/postgresql/16/bin; ROOT=$(cd "$(dirname "$0")/../.." && pwd)
rm -rf "$D"; mkdir -p "$D"; chown postgres "$D"
su postgres -c "$B/initdb -D $D/data -A trust >/dev/null && $B/pg_ctl -D $D/data -o '-k $D -p 55432 -c listen_addresses=' -l $D/log -w start >/dev/null"
trap 'su postgres -c "$B/pg_ctl -D $D/data -m fast stop >/dev/null"' EXIT
P="psql -h $D -p 55432 -U postgres -q -v ON_ERROR_STOP=1 -d postgres"
$P -f "$ROOT/tests/sql/perf-360-harness-stubs.sql" >/dev/null 2>&1
for f in 20261118183000_perf_external_feedback_foundation 20261119120000_perf_360_group_cycle_quota 20261119130000_perf_review_kinds_by_mode 20261119140000_perf_360_admin_screen_rpcs 20261119150000_perf_360_included_credit_issuance 20261119160000_perf_360_reidentification_guards 20261119180000_perf_external_feedback_360_only 20261119190000_perf_360_credits_from_paid_licenses 20261119200000_perf_360_history 20261119210000_perf_admin_policies_without_private_helper 20261118184000_screening_background_foundation 20261119170000_screening_operator_seat_and_withdrawal 20261119220000_bloque2_fk_indexes; do
  $P -f "$ROOT/supabase/migrations/$f.sql" >/dev/null 2>&1
done
$P -f "$ROOT/tests/sql/perf-360-quota.test.sql" 2>&1 | grep -E "PASS|ERROR|ALL_"
$P -f "$ROOT/tests/sql/screening.test.sql" 2>&1 | grep -E "PASS|ERROR|ALL_"

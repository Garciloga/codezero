#!/usr/bin/env bash
# Runs ONLY in GitHub Actions against disposable Postgres service on localhost.
# No Stripe, Supabase, customer data, Vercel, PAC, or production calls.
set -Eeuo pipefail
export PGHOST=127.0.0.1 PGPORT=55433 PGUSER=postgres
export PGPASSWORD=finance_disposable_local_only PGDATABASE=postgres
psql -v ON_ERROR_STOP=1 -q <<'SQL'
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE TABLE public.profiles (id uuid PRIMARY KEY, role text NOT NULL DEFAULT 'student');
CREATE TABLE public.admin_audit_log (
 id bigint generated always as identity primary key,
 actor_user_id uuid, action text not null, target_type text not null,
 target_id text, metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now());
INSERT INTO public.profiles(id,role) VALUES
 ('00000000-0000-4000-8000-000000000001','owner'),
 ('00000000-0000-4000-8000-000000000002','student');
GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.admin_audit_log TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.admin_audit_log_id_seq TO service_role;
SQL
for sql in  supabase/drafts/2026-10/20261011121000_internal_rbac_finance_mx_draft.sql  supabase/drafts/2026-10/20261011124500_finance_obligation_tracking_draft.sql  supabase/drafts/2026-10/20261011130000_internal_staff_multirole_draft.sql  supabase/drafts/2026-10/20261013001500_finance_reconciliation_cfdi.DRAFT.sql
do psql -v ON_ERROR_STOP=1 -q -f "$sql"; done

# 2 settled invoice events for the same 100 MXN receivable, each 75 MXN.
# Under a real PostgreSQL row lock exactly one must commit.
psql -v ON_ERROR_STOP=1 -q <<'SQL'
INSERT INTO public.finance_obligations
(id,direction,counterparty,description,amount_total,amount_paid,due_date,state,created_by)
VALUES('a1000000-0000-4000-8000-000000000001','receivable',
  'Cliente sintético','Prueba de concurrencia',100,0,'2026-11-01','open',
  '00000000-0000-4000-8000-000000000001');
INSERT INTO public.finance_external_evidence
(id,source,external_ref,fingerprint_sha256,kind,currency,amount_minor,
 occurred_on,settlement_state,obligation_id,submitted_by)
VALUES
('b1000000-0000-4000-8000-000000000001','stripe','stripe_test_evt_001',
 repeat('a',64),'collection','MXN',7500,'2026-10-13','settled',
 'a1000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),
('b1000000-0000-4000-8000-000000000002','stripe','stripe_test_evt_002',
 repeat('b',64),'collection','MXN',7500,'2026-10-13','settled',
 'a1000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001');
SQL
function approve() {
 psql -Atq -v ON_ERROR_STOP=1 -c  "SELECT public.finance_apply_reviewed_evidence('$1','00000000-0000-4000-8000-000000000002')" 
}
approve b1000000-0000-4000-8000-000000000001 >/tmp/finance-a.out 2>/tmp/finance-a.err &
pid_a=$!
approve b1000000-0000-4000-8000-000000000002 >/tmp/finance-b.out 2>/tmp/finance-b.err &
pid_b=$!
if wait "$pid_a"; then exit_a=0; else exit_a=$?; fi
if wait "$pid_b"; then exit_b=0; else exit_b=$?; fi
if [[ "$(( (exit_a == 0) + (exit_b == 0) ))" != 1 ]]; then
  echo "FAIL: exactly one competing payment must succeed"
  echo "payment A exit=$exit_a; payment B exit=$exit_b"
  exit 1
fi
getval(){ psql -Atq -v ON_ERROR_STOP=1 -c "$1" | tr -d '[:space:]'; }
paid=$(getval "select amount_paid from public.finance_obligations where id='a1000000-0000-4000-8000-000000000001'")
records=$(getval "select count(*) from public.finance_obligation_payments")
applied=$(getval "select count(*) from public.finance_external_evidence where review_state='applied'")
audit=$(getval "select count(*) from public.admin_audit_log where action='finance_external_evidence_applied'")
if [[ "$paid" != '75.00' || "$records" != 1 || "$applied" != 1 || "$audit" != 1 ]]; then
  echo "FAIL: serialization violated paid=$paid records=$records applied=$applied audit=$audit"
  exit 1
fi
# Duplicate delivery of winning evidence: must return same ID, with no extra audit event.
if [[ "$exit_a" == 0 ]]; then winner=b1000000-0000-4000-8000-000000000001; else winner=b1000000-0000-4000-8000-000000000002; fi
approve "$winner" >/tmp/finance-retry.out
[[ "$(getval "select count(*) from public.finance_obligation_payments")" == 1 ]]
[[ "$(getval "select count(*) from public.admin_audit_log where action='finance_external_evidence_applied'")" == 1 ]]
# SQL-restricted roles may not execute the approval RPC or read evidence even with direct connections.
for role in anon authenticated; do
  can_execute=$(getval "select has_function_privilege('$role','public.finance_apply_reviewed_evidence(uuid,uuid)','EXECUTE')")
  can_read=$(getval "select has_table_privilege('$role','public.finance_external_evidence','SELECT')")
  [[ "$can_execute" == 'f' && "$can_read" == 'f' ]] || { echo "FAIL: $role privilege leak"; exit 1; }
done
echo "PASS: real Postgres concurrent attempts => one successful 75.00 MXN payment, one rejection, one audit, replay idempotent, roles denied"

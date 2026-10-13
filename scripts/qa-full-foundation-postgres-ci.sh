#!/usr/bin/env bash
# CI ONLY. Disposable PostgreSQL17 with no host ports or network.
set -euo pipefail
if [[ "${GITHUB_ACTIONS:-}" != "true" || "${GARCILOGA_DISPOSABLE_PG_REHEARSAL:-}" != "1" ]]; then
 echo "CI_ONLY_NO_LOCAL_DATABASE_RUN" >&2; exit 2
fi
name="garciloga-accounts-qa-${GITHUB_RUN_ID:-manual}"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker run -d --rm --network none --tmpfs /var/lib/postgresql/data:rw,size=512m \
 --name "$name" -e POSTGRES_PASSWORD=qa_disposable_only postgres:17-alpine >/dev/null
ready=0
for i in $(seq 1 40); do
 if docker exec "$name" pg_isready -U postgres -d postgres >/dev/null 2>&1; then ready=1; break; fi
 sleep 1
done
[[ "$ready" == 1 ]] || { echo "PG_NOT_READY" >&2; exit 1; }
# Wait for the official image to finish its init-time temporary server shutdown.
sleep 3

docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO authenticated,service_role;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text NOT NULL,raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated,service_role;
SQL
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
 < supabase/local_qa_drafts/010_account_foundation.sql >/dev/null 2>&1; then
 echo "UNGUARDED_SQL_EXECUTED" >&2; exit 1
fi
[[ "$(docker exec "$name" psql -XAt -U postgres -d postgres -c \
 "select count(*) from pg_tables where schemaname='public' and tablename='profiles'")" == "0" ]] ||
 { echo "SQL_GUARD_DID_NOT_ROLLBACK" >&2; exit 1; }
node --input-type=module -e '
import {readFileSync} from "node:fs";
import {buildFullFoundationSql} from "./scripts/garciloga-local-full-foundation.mjs";
const files=["010_account_foundation.sql","020_academy_foundation.sql","030_rate_limit_foundation.sql","040_support_foundation.sql","050_organization_foundation.sql"];
process.stdout.write(buildFullFoundationSql(files.map(f=>readFileSync("./supabase/local_qa_drafts/"+f,"utf8"))));
' | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null
relations="$(docker exec -i "$name" psql -XAt -U postgres -d postgres <<'SQL'
select count(*) from (
values ('public.profiles'),('public.plans'),('public.usage_monthly'),
 ('public.levels'),('public.lessons'),('public.lesson_progress'),
 ('public.exam_attempts'),('public.project_submissions'),
 ('public.api_rate_limits'),('public.support_tickets'),('public.support_ticket_messages'),
 ('public.organizations'),('public.organization_memberships'),('codezero_private.organization_access')
) v(n) where to_regclass(v.n) is not null;
SQL
)"
[[ "$relations" == "14" ]] || { echo "LOCAL_14_TABLE_CONTRACT_NOT_MET" >&2; exit 1; }
privileges="$(docker exec -i "$name" psql -XAt -U postgres -d postgres <<'SQL'
select not has_column_privilege('authenticated','public.profiles','role','UPDATE')
and not has_column_privilege('authenticated','public.profiles','status','UPDATE')
and not has_column_privilege('authenticated','public.profiles','plan_name','UPDATE')
and not has_column_privilege('authenticated','public.profiles','stripe_customer_id','UPDATE')
and not has_column_privilege('authenticated','public.profiles','stripe_subscription_id','UPDATE')
and has_column_privilege('authenticated','public.profiles','full_name','UPDATE')
and (select relrowsecurity from pg_class where oid='public.profiles'::regclass);
SQL
)"
if [[ "$privileges" != "t" && "$privileges" != "true" ]]; then
  printf "COMBINED_BOOLEAN=%q\\n" "$privileges" >&2
  echo "SENSITIVE_COLUMN_GRANT_FAILED. Non-sensitive boolean audit:" >&2
  docker exec "$name" psql -XAt -U postgres -d postgres -c \
   "select 'role_update='||has_column_privilege('authenticated','public.profiles','role','UPDATE')||
   ',status_update='||has_column_privilege('authenticated','public.profiles','status','UPDATE')||
   ',plan_update='||has_column_privilege('authenticated','public.profiles','plan_name','UPDATE')||
   ',stripe_customer_update='||has_column_privilege('authenticated','public.profiles','stripe_customer_id','UPDATE')||
   ',stripe_subscription_update='||has_column_privilege('authenticated','public.profiles','stripe_subscription_id','UPDATE')||
   ',full_name_update='||has_column_privilege('authenticated','public.profiles','full_name','UPDATE')||
   ',rls='||(select relrowsecurity from pg_class where oid='public.profiles'::regclass)" >&2
  exit 1
fi
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
insert into auth.users(id,email,raw_user_meta_data) values
('11111111-1111-4111-8111-111111111111','synthetic@example.invalid','{"full_name":"QA Synthetic"}'::jsonb);
SQL
[[ "$(docker exec "$name" psql -XAt -U postgres -d postgres -c \
 "select count(*) from public.profiles p join public.usage_monthly u on u.user_id=p.id where p.role='user' and p.full_name='QA Synthetic'")" == "1" ]] ||
 { echo "PROFILE_TRIGGER_FAILED" >&2; exit 1; }
own_count="$(docker exec -i "$name" psql -XAt -U postgres -d postgres <<'SQL'
set role authenticated;
set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
select count(*) from public.profiles;
SQL
)"
[[ "${own_count##*$'\n'}" == "1" ]] || { echo "OWN_RLS_FAILED" >&2; exit 1; }
other_count="$(docker exec -i "$name" psql -XAt -U postgres -d postgres <<'SQL'
set role authenticated;
set request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
select count(*) from public.profiles;
SQL
)"
[[ "${other_count##*$'\n'}" == "0" ]] || { echo "OTHER_USER_VISIBLE" >&2; exit 1; }
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null 2>&1 <<'SQL'
set role authenticated;
set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
update public.profiles set role='owner' where id='11111111-1111-4111-8111-111111111111';
SQL
then echo "PRIVILEGED_UPDATE_ALLOWED" >&2; exit 1; fi
if node --input-type=module -e '
import {readFileSync} from "node:fs";
import {buildFullFoundationSql} from "./scripts/garciloga-local-full-foundation.mjs";
const files=["010_account_foundation.sql","020_academy_foundation.sql","030_rate_limit_foundation.sql","040_support_foundation.sql","050_organization_foundation.sql"];
process.stdout.write(buildFullFoundationSql(files.map(f=>readFileSync("./supabase/local_qa_drafts/"+f,"utf8"))));
' | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null 2>&1; then
 echo "DUPLICATE_SQL_ALLOWED" >&2; exit 1
fi
# Cross-tenant acceptance is performed only inside the container created above:
# no production credentials, no external network, no host port, one transaction, rollback.
{
 printf "BEGIN;\nSET LOCAL garciloga.qa_ci_disposable='isolated-postgres17';\n"
 cat supabase/local_qa_drafts/070_mvp_qa_acceptance.sql
} | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null
echo 'PASS MVP synthetic tenant A/B, Free lessons, tickets, auth grants, isolation and rollback'
# Email notifications: draft SQL runs only in a disposable, network-isolated PG17.
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
 < docs/operations/drafts/garciloga-automatic-email.DRAFT.sql >/dev/null
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
alter role service_role bypassrls;
insert into auth.users(id,email,raw_user_meta_data) values
('22222222-2222-4222-8222-222222222222','qa-notice-2@example.invalid','{"full_name":"Other QA User"}');
insert into public.notification_email_preferences(user_id,opted_in,enabled_types) values
('11111111-1111-4111-8111-111111111111',true,array['ticket']),
('22222222-2222-4222-8222-222222222222',false,array[]::text[]);
insert into public.notification_email_outbox(user_id,event_key,category) values
('11111111-1111-4111-8111-111111111111','ticket:qa:1','ticket')
on conflict (user_id,event_key) do nothing;
insert into public.notification_email_outbox(user_id,event_key,category) values
('11111111-1111-4111-8111-111111111111','ticket:qa:1','ticket')
on conflict (user_id,event_key) do nothing;
SQL
notice_own="$(docker exec -i "$name" psql -XAt -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
set role authenticated;
set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
select count(*) from public.notification_email_preferences;
SQL
)"
[[ "$(printf '%s\n' "$notice_own" | tail -n1)" == "1" ]] || { echo "NOTICE_OWN_RLS_FAILED" >&2; exit 1; }
notice_other="$(docker exec -i "$name" psql -XAt -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
set role authenticated;
set request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
select count(*) from public.notification_email_preferences;
SQL
)"
[[ "$(printf '%s\n' "$notice_other" | tail -n1)" == "0" ]] || { echo "NOTICE_CROSS_USER_VISIBLE" >&2; exit 1; }
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null 2>&1 <<'SQL'
set role authenticated;
select count(*) from public.notification_email_outbox;
SQL
then echo "NOTICE_OUTBOX_USER_READ_ALLOWED" >&2; exit 1; fi
notice_claim="$(docker exec -i "$name" psql -XAt -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
set role service_role;
select count(*) from public.claim_notification_email_batch(10);
SQL
)"
[[ "$(printf '%s\n' "$notice_claim" | tail -n1)" == "1" ]] || { echo "NOTICE_CLAIM_FAILED" >&2; exit 1; }
notice_state="$(docker exec -i "$name" psql -XAt -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
select status||':'||attempts from public.notification_email_outbox where event_key='ticket:qa:1';
SQL
)"
[[ "$notice_state" == "sending:1" ]] || { echo "NOTICE_CLAIM_STATE_FAILED" >&2; exit 1; }
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
 -c "update public.notification_email_outbox set locked_at=now()-interval '16 minutes' where event_key='ticket:qa:1'" >/dev/null
notice_reclaim="$(docker exec -i "$name" psql -XAt -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
set role service_role;
select attempts from public.claim_notification_email_batch(10);
SQL
)"
[[ "$(printf '%s\n' "$notice_reclaim" | tail -n1)" == "2" ]] || { echo "NOTICE_STALE_LOCK_RETRY_FAILED" >&2; exit 1; }
echo "NOTICE_DISPOSABLE_POSTGRES_CONTRACT_PASS"
echo '{"kind":"DISPOSABLE_PG17_FULL_FOUNDATION_REHEARSAL","result":"PASS","privileged_columns_denied":true,"rls_isolation":true,"synthetic_trigger":true,"duplicate_rejected":true,"local_windows_applied":false,"e2e_certified":false,"production_approved":false}'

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
import {buildGuardedSql} from "./scripts/garciloga-local-account-convert.mjs";
process.stdout.write(buildGuardedSql(readFileSync("./supabase/local_qa_drafts/010_account_foundation.sql","utf8")));
' | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null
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
import {buildGuardedSql} from "./scripts/garciloga-local-account-convert.mjs";
process.stdout.write(buildGuardedSql(readFileSync("./supabase/local_qa_drafts/010_account_foundation.sql","utf8")));
' | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null 2>&1; then
 echo "DUPLICATE_SQL_ALLOWED" >&2; exit 1
fi
# Additive profile parity rehearsal on a disposable DB with a synthetic user.
# Real user records and Windows are NOT touched by this CI job.
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  < supabase/local_qa_drafts/060_profile_parity_additive.sql >/dev/null 2>&1; then
  :
else
  echo "PROFILE_PARITY_SQL_FAILED" >&2; exit 1
fi
parity="$(docker exec "$name" psql -XAt -U postgres -d postgres -c \
 "select (p.full_name='QA Synthetic' and p.plan_name='free' and p.status='active' and
 p.avatar_version is null and p.billing_status is null and
 p.learning_position_key is null and p.stripe_cancel_at_period_end=false and
 not has_column_privilege('authenticated','public.profiles','avatar_version','UPDATE') and
 not has_column_privilege('authenticated','public.profiles','billing_status','UPDATE') and
 not has_column_privilege('authenticated','public.profiles','learning_position_key','UPDATE') and
 not has_column_privilege('authenticated','public.profiles','stripe_cancel_at_period_end','UPDATE') and
 (select count(*) from public.usage_monthly u where u.user_id=p.id)=1)::text
 from public.profiles p")"
[[ "$parity" == "t" || "$parity" == "true" ]] ||
 { echo "PROFILE_PARITY_DATA_OR_GRANTS_FAILED" >&2; exit 1; }
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  < supabase/local_qa_drafts/060_profile_parity_additive.sql >/dev/null 2>&1; then
  echo "PROFILE_PARITY_DUPLICATE_SQL_ALLOWED" >&2; exit 1
fi
echo '{"kind":"DISPOSABLE_PG17_ACCOUNT_REHEARSAL","result":"PASS","privileged_columns_denied":true,"rls_isolation":true,"synthetic_trigger":true,"duplicate_rejected":true,"profile_parity_additive_pass":true,"local_windows_applied":false,"e2e_certified":false,"production_approved":false}'

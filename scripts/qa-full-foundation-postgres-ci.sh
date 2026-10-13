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
CREATE ROLE service_role BYPASSRLS; -- match real Supabase internal role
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
# Academic checkpoint extension is independently guarded, opt-in, non-certifying.
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
 < supabase/local_qa_drafts/070_academic_progress_checkpoints.sql >/dev/null 2>&1; then
 echo "ACADEMIC_CHECKPOINT_UNGUARDED" >&2; exit 1
fi
{
 printf "BEGIN;\\nSET LOCAL garciloga.local_qa_explicit = 'garciloga-codezero-workspace-sandbox';\\n"
 cat supabase/local_qa_drafts/070_academic_progress_checkpoints.sql
 printf "\\nCOMMIT;\\n"
} | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null

docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
INSERT INTO auth.users(id,email) VALUES
 ('22222222-2222-4222-8222-222222222222','second-synthetic@example.invalid');
INSERT INTO public.courses(slug,title) VALUES ('qa-checkpoint','Checkpoint QA');
INSERT INTO public.levels(course_id,level_number,slug,title,sort_order)
 SELECT id,1,'qa-checkpoint-level','QA Level',1 FROM public.courses WHERE slug='qa-checkpoint';
INSERT INTO public.lessons(level_id,slug,title,sort_order)
 SELECT id,'qa-checkpoint-lesson','QA Lesson',1 FROM public.levels WHERE slug='qa-checkpoint-level';
INSERT INTO public.lessons(level_id,slug,title,sort_order,status)
 SELECT id,'qa-unpublished-lesson','QA Draft',2,'draft' FROM public.levels WHERE slug='qa-checkpoint-level';
SQL

if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null 2>&1 <<'SQL'
SET ROLE authenticated;
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT public.record_academic_lesson_checkpoint(
 '11111111-1111-4111-8111-111111111111'::uuid,1,50);
SQL
then echo "CLIENT_COULD_WRITE_ACADEMIC_CHECKPOINT" >&2; exit 1; fi

docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
SET ROLE service_role;
SELECT public.record_academic_lesson_checkpoint(
 '11111111-1111-4111-8111-111111111111'::uuid,
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-lesson'),25);
SELECT public.record_academic_lesson_checkpoint(
 '11111111-1111-4111-8111-111111111111'::uuid,
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-lesson'),75);
SELECT public.record_academic_lesson_checkpoint(
 '11111111-1111-4111-8111-111111111111'::uuid,
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-lesson'),50);
SQL

docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
DO $test$
BEGIN
 IF (SELECT reading_percent FROM public.academic_lesson_checkpoints
     WHERE user_id='11111111-1111-4111-8111-111111111111') <> 75
 OR (SELECT count(*) FROM public.academic_lesson_checkpoints) <> 1
 OR (SELECT count(*) FROM public.lesson_progress) <> 0
 OR has_table_privilege('authenticated','public.academic_lesson_checkpoints','INSERT')
 OR has_table_privilege('anon','public.academic_lesson_checkpoints','SELECT')
 OR has_function_privilege('authenticated',
   'public.record_academic_lesson_checkpoint(uuid,bigint,integer)','EXECUTE')
 THEN RAISE EXCEPTION 'ACADEMIC_CHECKPOINT_INTEGRITY_FAILED'; END IF;
END $test$;
SQL
one="$(docker exec -i "$name" psql -XAt -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
SET ROLE authenticated;
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT count(*) FROM public.academic_lesson_checkpoints;
SQL
)"
two="$(docker exec -i "$name" psql -XAt -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
SET ROLE authenticated;
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
SELECT count(*) FROM public.academic_lesson_checkpoints;
SQL
)"
[[ "${one##*,"result":"PASS","privileged_columns_denied":true,"rls_isolation":true,"synthetic_trigger":true,"duplicate_rejected":true,"local_windows_applied":false,"e2e_certified":false,"production_approved":false}'
\\n'}" == "1" && "${two##*,"result":"PASS","privileged_columns_denied":true,"rls_isolation":true,"synthetic_trigger":true,"duplicate_rejected":true,"local_windows_applied":false,"e2e_certified":false,"production_approved":false}'
\\n'}" == "0" ]] ||
 { echo "ACADEMIC_CHECKPOINT_CROSS_USER_LEAK" >&2; exit 1; }
echo '{"kind":"ACADEMIC_CHECKPOINT_PG17","result":"PASS","monotonic":true,"owner_rls":true,"verified_progress_unchanged":true,"production_approved":false}'
echo '{"kind":"DISPOSABLE_PG17_FULL_FOUNDATION_REHEARSAL","result":"PASS","privileged_columns_denied":true,"rls_isolation":true,"synthetic_trigger":true,"duplicate_rejected":true,"local_windows_applied":false,"e2e_certified":false,"production_approved":false}'

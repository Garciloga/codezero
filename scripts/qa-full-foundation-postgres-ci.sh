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
CREATE ROLE service_role BYPASSRLS; -- mirror Supabase server privileges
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
# Extension is separate from the 15-object foundation; local guard is mandatory.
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
# Invalid percentages cannot masquerade as verified 100% completion.
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null 2>&1 <<'SQL'
SET ROLE service_role;
SELECT public.record_academic_lesson_checkpoint(
 '11111111-1111-4111-8111-111111111111'::uuid,
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-lesson'),100);
SQL
then echo "CHECKPOINT_100_PERCENT_ALLOWED" >&2; exit 1; fi

# Draft lessons and suspended accounts can never acquire a fresh checkpoint.
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
INSERT INTO public.lessons(level_id,slug,title,sort_order,status)
 SELECT id,'qa-unpublished-lesson','QA Draft',2,'draft'
 FROM public.levels WHERE slug='qa-checkpoint-level';
UPDATE public.profiles SET status='suspended'
 WHERE id='22222222-2222-4222-8222-222222222222';
SQL
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null 2>&1 <<'SQL'
SET ROLE service_role;
SELECT public.record_academic_lesson_checkpoint(
 '11111111-1111-4111-8111-111111111111'::uuid,
 (SELECT id FROM public.lessons WHERE slug='qa-unpublished-lesson'),50);
SQL
then echo "DRAFT_CHECKPOINT_ALLOWED" >&2; exit 1; fi
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null 2>&1 <<'SQL'
SET ROLE service_role;
SELECT public.record_academic_lesson_checkpoint(
 '22222222-2222-4222-8222-222222222222'::uuid,
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-lesson'),50);
SQL
then echo "SUSPENDED_CHECKPOINT_ALLOWED" >&2; exit 1; fi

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
[[ "$(printf '%s\n' "$one" | tail -n 1)" == "1" && "$(printf '%s\n' "$two" | tail -n 1)" == "0" ]] ||
 { echo "ACADEMIC_CHECKPOINT_CROSS_USER_LEAK" >&2; exit 1; }

# Checkpoint DB-level prerequisite gate. Reuse the same disposable database;
# restore the fixture to one marker and zero graded rows before rollback tests.
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
INSERT INTO public.lessons(level_id,slug,title,sort_order)
 SELECT id,'qa-checkpoint-second','Second published lesson',3
 FROM public.levels WHERE slug='qa-checkpoint-level';
SQL
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null 2>&1 <<'SQL'
SET ROLE service_role;
SELECT public.record_academic_lesson_checkpoint(
 '11111111-1111-4111-8111-111111111111'::uuid,
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-second'),65);
SQL
then echo "ACADEMIC_CHECKPOINT_LOCKED_LESSON_WRITABLE" >&2; exit 1; fi
[[ "$(docker exec "$name" psql -XAt -U postgres -d postgres -c \
 "SELECT count(*) FROM public.academic_lesson_checkpoints c JOIN public.lessons l ON l.id=c.lesson_id WHERE l.slug='qa-checkpoint-second'")" == "0" ]] ||
 { echo "ACADEMIC_CHECKPOINT_LOCKED_LESSON_PERSISTED" >&2; exit 1; }

docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
INSERT INTO public.lesson_progress(user_id,lesson_id,status,progress_percent)
 SELECT '11111111-1111-4111-8111-111111111111'::uuid,id,'completed',100
 FROM public.lessons WHERE slug='qa-checkpoint-lesson';
SQL
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
SET ROLE service_role;
SELECT public.record_academic_lesson_checkpoint(
 '11111111-1111-4111-8111-111111111111'::uuid,
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-second'),65);
SQL
[[ "$(docker exec "$name" psql -XAt -U postgres -d postgres -c \
 "SELECT c.reading_percent FROM public.academic_lesson_checkpoints c JOIN public.lessons l ON l.id=c.lesson_id WHERE l.slug='qa-checkpoint-second'")" == "65" ]] ||
 { echo "ACADEMIC_CHECKPOINT_UNLOCKED_LESSON_NOT_PERSISTED" >&2; exit 1; }

docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
DELETE FROM public.academic_lesson_checkpoints WHERE lesson_id =
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-second');
DELETE FROM public.lesson_progress WHERE lesson_id =
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-lesson');
SQL
[[ "$(docker exec "$name" psql -XAt -U postgres -d postgres -c \
 "SELECT count(*) FROM public.academic_lesson_checkpoints")" == "1" ]] ||
 { echo "ACADEMIC_CHECKPOINT_PREREQUISITE_QA_CLEANUP_FAILED" >&2; exit 1; }

# Historical completed lessons stay open for review even with gaps in earlier
# imported progression records. The server gate and SQL policy must agree.
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
INSERT INTO public.lesson_progress(user_id,lesson_id,status,progress_percent)
 SELECT '11111111-1111-4111-8111-111111111111'::uuid,id,'completed',100
 FROM public.lessons WHERE slug='qa-checkpoint-second';
SQL
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
SET ROLE service_role;
SELECT public.record_academic_lesson_checkpoint(
 '11111111-1111-4111-8111-111111111111'::uuid,
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-second'),60);
SQL
[[ "$(docker exec "$name" psql -XAt -U postgres -d postgres -c \
 "SELECT c.reading_percent FROM public.academic_lesson_checkpoints c JOIN public.lessons l ON l.id=c.lesson_id WHERE l.slug='qa-checkpoint-second'")" == "60" ]] ||
 { echo "ACADEMIC_CHECKPOINT_LEGACY_COMPLETED_REVIEW_BLOCKED" >&2; exit 1; }
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
DELETE FROM public.academic_lesson_checkpoints WHERE lesson_id =
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-second');
DELETE FROM public.lesson_progress WHERE lesson_id =
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-second');
SQL
[[ "$(docker exec "$name" psql -XAt -U postgres -d postgres -c \
 "SELECT count(*) FROM public.lesson_progress")" == "0" ]] ||
 { echo "ACADEMIC_CHECKPOINT_LEGACY_QA_CLEANUP_FAILED" >&2; exit 1; }

# Editorial fixture: two published lessons cannot share sort_order in one level.
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
INSERT INTO public.lessons(level_id,slug,title,sort_order)
 SELECT id,'qa-checkpoint-duplicate','Ambiguous position',3
 FROM public.levels WHERE slug='qa-checkpoint-level';
SQL
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null 2>&1 <<'SQL'
SET ROLE service_role;
SELECT public.record_academic_lesson_checkpoint(
 '11111111-1111-4111-8111-111111111111'::uuid,
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-lesson'),60);
SQL
then echo "ACADEMIC_CHECKPOINT_DUPLICATE_ORDER_ALLOWED" >&2; exit 1; fi
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
DELETE FROM public.lessons WHERE slug='qa-checkpoint-duplicate';
SQL
[[ "$(docker exec "$name" psql -XAt -U postgres -d postgres -c \
 "SELECT count(*) FROM public.academic_lesson_checkpoints")" == "1" ]] ||
 { echo "ACADEMIC_CHECKPOINT_DUPLICATE_ORDER_CLEANUP_FAILED" >&2; exit 1; }

# Release rehearsal: two-gate migration + strictly non-destructive rollback,
# in the same disposable postgres:17 container, still without network or host ports.
# Unapproved SQL must not be promoted to supabase/migrations.
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
 < docs/operations/drafts/academic-checkpoint-rollback-20261013.DRAFT.sql >/dev/null 2>&1; then
 echo "CHECKPOINT_ROLLBACK_WITHOUT_GUARD_ALLOWED" >&2; exit 1
fi
if {
 printf "BEGIN;\nSET LOCAL garciloga.qa_ci_disposable = 'isolated-postgres17';\n"
 printf "SET LOCAL garciloga.checkpoint_release_rehearsal = 'disposable-only-confirmed';\n"
 cat docs/operations/drafts/academic-checkpoint-rollback-20261013.DRAFT.sql
 printf "\nCOMMIT;\n"
} | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null 2>&1; then
 echo "CHECKPOINT_ROLLBACK_WITH_DATA_ALLOWED" >&2; exit 1
fi
# A failed rollback must leave the original checkpoint and grades untouched.
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
DO $check$
BEGIN
 IF (SELECT count(*) FROM public.academic_lesson_checkpoints) <> 1
 OR (SELECT reading_percent FROM public.academic_lesson_checkpoints) <> 75
 OR (SELECT count(*) FROM public.lesson_progress) <> 0
 THEN RAISE EXCEPTION 'CHECKPOINT_ROLLBACK_CHANGED_DATA'; END IF;
END $check$;
SQL
# Only the disposable synthetic marker is cleared, never an actual user record.
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
DELETE FROM public.academic_lesson_checkpoints
 WHERE user_id = '11111111-1111-4111-8111-111111111111';
SQL
{
 printf "BEGIN;\nSET LOCAL garciloga.qa_ci_disposable = 'isolated-postgres17';\n"
 printf "SET LOCAL garciloga.checkpoint_release_rehearsal = 'disposable-only-confirmed';\n"
 cat docs/operations/drafts/academic-checkpoint-rollback-20261013.DRAFT.sql
 printf "\nCOMMIT;\n"
} | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null
# Both objects should be absent after the isolated, empty-table rollback.
[[ "$(docker exec "$name" psql -XAt -U postgres -d postgres -c \
 "SELECT to_regclass('public.academic_lesson_checkpoints') IS NULL AND
 to_regprocedure('public.record_academic_lesson_checkpoint(uuid,bigint,integer)') IS NULL;")" == "t" ]] ||
 { echo "CHECKPOINT_ROLLBACK_DID_NOT_REMOVE_OWN_OBJECTS" >&2; exit 1; }
if docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
 < docs/operations/drafts/academic-checkpoint-promotion-20261013.DRAFT.sql >/dev/null 2>&1; then
 echo "CHECKPOINT_PROMOTION_WITHOUT_GUARD_ALLOWED" >&2; exit 1
fi
{
 printf "BEGIN;\nSET LOCAL garciloga.qa_ci_disposable = 'isolated-postgres17';\n"
 printf "SET LOCAL garciloga.checkpoint_release_rehearsal = 'disposable-only-confirmed';\n"
 cat docs/operations/drafts/academic-checkpoint-promotion-20261013.DRAFT.sql
 printf "\nCOMMIT;\n"
} | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null
if {
 printf "BEGIN;\nSET LOCAL garciloga.qa_ci_disposable = 'isolated-postgres17';\n"
 printf "SET LOCAL garciloga.checkpoint_release_rehearsal = 'disposable-only-confirmed';\n"
 cat docs/operations/drafts/academic-checkpoint-promotion-20261013.DRAFT.sql
 printf "\nCOMMIT;\n"
} | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null 2>&1; then
 echo "CHECKPOINT_PROMOTION_REPLAY_ALLOWED" >&2; exit 1
fi
# Reinstalled function must still be monotonic, owner-readable only and
# incapable of changing verified lesson progress.
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
SET ROLE service_role;
SELECT public.record_academic_lesson_checkpoint(
 '11111111-1111-4111-8111-111111111111'::uuid,
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-lesson'),50);
SELECT public.record_academic_lesson_checkpoint(
 '11111111-1111-4111-8111-111111111111'::uuid,
 (SELECT id FROM public.lessons WHERE slug='qa-checkpoint-lesson'),25);
RESET ROLE;
DO $check$
BEGIN
 IF (SELECT reading_percent FROM public.academic_lesson_checkpoints) <> 50
 OR (SELECT count(*) FROM public.lesson_progress) <> 0
 OR has_table_privilege('authenticated','public.academic_lesson_checkpoints','INSERT')
 OR has_function_privilege('authenticated',
  'public.record_academic_lesson_checkpoint(uuid,bigint,integer)','EXECUTE')
 OR NOT (SELECT relrowsecurity FROM pg_class
    WHERE oid='public.academic_lesson_checkpoints'::regclass)
 THEN RAISE EXCEPTION 'CHECKPOINT_RELEASE_REHEARSAL_INTEGRITY_FAILED'; END IF;
END $check$;
SQL
echo '{"kind":"ACADEMIC_CHECKPOINT_RELEASE_REHEARSAL","result":"PASS","guarded_promotion":true,"rollback_rejects_existing_data":true,"empty_rollback":true,"monotonic":true,"production_approved":false}'

echo '{"kind":"ACADEMIC_CHECKPOINT_PG17","result":"PASS","monotonic":true,"owner_rls":true,"verified_progress_unchanged":true,"production_approved":false}'
echo '{"kind":"DISPOSABLE_PG17_FULL_FOUNDATION_REHEARSAL","result":"PASS","privileged_columns_denied":true,"rls_isolation":true,"synthetic_trigger":true,"duplicate_rejected":true,"local_windows_applied":false,"e2e_certified":false,"production_approved":false}'

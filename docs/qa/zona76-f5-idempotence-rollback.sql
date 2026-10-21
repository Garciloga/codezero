-- QA-only regression for idempotent F5 CHECK constraint, full rollback.
-- Intentionally uses temporary table; does not modify public.support_tickets.
-- To reproduce: execute entire file as a single SQL transaction in QA.
begin;
create temp table zona76_support_fixture (affected_module text) on commit drop;
do $test_create$
begin
 if not exists (
   select 1 from pg_constraint
   where conrelid = 'pg_temp.zona76_support_fixture'::regclass
     and conname='support_tickets_affected_module_size'
 ) then
   alter table pg_temp.zona76_support_fixture
     add constraint support_tickets_affected_module_size
     check(char_length(affected_module) between 1 and 80);
 end if;
end
$test_create$;
do $test_repeat$
begin
 if not exists (
   select 1 from pg_constraint
   where conrelid = 'pg_temp.zona76_support_fixture'::regclass
     and conname='support_tickets_affected_module_size'
 ) then
   alter table pg_temp.zona76_support_fixture
     add constraint support_tickets_affected_module_size
     check(char_length(affected_module) between 1 and 80);
 end if;
end
$test_repeat$;
do $verify$
begin
 if (select count(*) from pg_constraint
     where conrelid='pg_temp.zona76_support_fixture'::regclass
       and conname='support_tickets_affected_module_size') <> 1 then
   raise exception 'duplicate, missing, or corrupted F5 CHECK constraint';
 end if;
end
$verify$;
rollback;
select 'PASS'::text as twice_applied_then_rolled_back,
       to_regclass('pg_temp.zona76_support_fixture') IS NULL AS no_persisted_fixture;

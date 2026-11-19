\set ON_ERROR_STOP on
create function pg_temp.expect_error(sql text, code text) returns void language plpgsql as $$
begin execute sql; raise exception 'EXPECTED % BUT SUCCEEDED: %', code, sql;
exception when others then if sqlerrm not like '%'||code||'%' then raise exception 'EXPECTED % GOT %', code, sqlerrm; end if;
 raise notice 'PASS %', code; end $$;
insert into public.organizations(id) values ('5a000000-0000-0000-0000-00000000000a'),('5b000000-0000-0000-0000-00000000000b');
insert into public.organization_memberships(organization_id,user_id,role,has_screening_seat) values
 ('5a000000-0000-0000-0000-00000000000a','5a100000-0000-0000-0000-000000000001','admin',true),
 ('5a000000-0000-0000-0000-00000000000a','5a100000-0000-0000-0000-000000000002','admin',false),
 ('5a000000-0000-0000-0000-00000000000a','5a100000-0000-0000-0000-000000000003','member',true),
 ('5b000000-0000-0000-0000-00000000000b','5b100000-0000-0000-0000-000000000001','admin',true);
do $$ begin if (select active from public.commercial_modules where key='screening_background') then raise exception 'module active'; end if;
 raise notice 'PASS module_inserted_inactive'; end $$;
-- S1 operator licensing: admin without seat, member with seat, other tenant -> forbidden
set test.uid='5a100000-0000-0000-0000-000000000002';
select pg_temp.expect_error($$select public.screening_case_create('5a000000-0000-0000-0000-00000000000a','Ana López','ana@example.com','Analista')$$,'SCREENING_FORBIDDEN');
set test.uid='5a100000-0000-0000-0000-000000000003';
select pg_temp.expect_error($$select public.screening_case_create('5a000000-0000-0000-0000-00000000000a','Ana López','ana@example.com','Analista')$$,'SCREENING_FORBIDDEN');
set test.uid='5b100000-0000-0000-0000-000000000001';
select pg_temp.expect_error($$select public.screening_case_create('5a000000-0000-0000-0000-00000000000a','Ana López','ana@example.com','Analista')$$,'SCREENING_FORBIDDEN');
-- S2 licensed admin creates; no checks before consent
set test.uid='5a100000-0000-0000-0000-000000000001';
create temp table t as select public.screening_case_create('5a000000-0000-0000-0000-00000000000a','Ana López','ana@example.com','Analista') r;
select pg_temp.expect_error($$select public.screening_check_update(((select r from t)->>'caseId')::uuid,'identity','verified','candidate_document','INE vigente revisada en entrevista')$$,'SCREENING_CONSENT_REQUIRED');
-- S3 consent, evidence, then link expiry still allows withdraw; evidence purged
reset role; set test.uid='';
select public.screening_candidate_consent((select r->>'consentToken' from t),'grant');
set test.uid='5a100000-0000-0000-0000-000000000001';
select public.screening_check_update(((select r from t)->>'caseId')::uuid,'identity','verified','candidate_document','INE vigente revisada en entrevista');
select pg_temp.expect_error($$select public.screening_case_finalize(((select r from t)->>'caseId')::uuid)$$,'SCREENING_CHECKS_UNRESOLVED');
update public.screening_cases set consent_link_expires_at=now()-interval '1 day';
set test.uid='';
do $$ begin
 if (select (public.screening_consent_preview((select r->>'consentToken' from t))->>'linkExpired')::boolean) is not true then raise exception 'preview after expiry'; end if;
 raise notice 'PASS preview_after_expiry_for_granted'; end $$;
select public.screening_candidate_consent((select r->>'consentToken' from t),'withdraw');
do $$ begin
 if exists(select 1 from public.screening_checks where evidence_summary is not null or evidence_source is not null) then raise exception 'evidence not purged'; end if;
 if (select status||'/'||consent_state from public.screening_cases)<>'cancelled/withdrawn' then raise exception 'bad state'; end if;
 raise notice 'PASS withdraw_after_expiry_purges_evidence'; end $$;
-- S4 expired pending link cannot be granted; reviewer cannot act after withdrawal
set test.uid='5a100000-0000-0000-0000-000000000001';
create temp table t2 as select public.screening_case_create('5a000000-0000-0000-0000-00000000000a','Luis Pérez','luis@example.com','Soporte') r;
update public.screening_cases set consent_link_expires_at=now()-interval '1 minute' where id=((select r from t2)->>'caseId')::uuid;
select pg_temp.expect_error($$select public.screening_candidate_consent((select r->>'consentToken' from t2),'grant')$$,'SCREENING_LINK_EXPIRED');
select pg_temp.expect_error($$select public.screening_check_update(((select r from t)->>'caseId')::uuid,'curp','in_review')$$,'SCREENING_CONSENT_REQUIRED');
-- S5 anon cannot read tables
set role anon;
select pg_temp.expect_error($$select count(*) from public.screening_cases$$,'permission denied');
reset role;
\echo ALL_SCREENING_SQL_TESTS_PASSED

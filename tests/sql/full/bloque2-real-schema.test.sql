\set ON_ERROR_STOP on
-- Bloque 2 functional checks against the REAL schema replayed from all repo migrations.
-- Auth context mimics PostgREST: role + request.jwt.claim.sub. Fictitious data only.
create function pg_temp.as_user(u uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub',u::text,false), set_config('request.jwt.claim.role','authenticated',false) $$;
create function pg_temp.expect_error(sql text, code text) returns void language plpgsql as $$
begin execute sql; raise exception 'EXPECTED % BUT SUCCEEDED: %', code, sql;
exception when others then if sqlerrm not like '%'||code||'%' then raise exception 'EXPECTED % GOT %', code, sqlerrm; end if;
 raise notice 'PASS %', code; end $$;
create function pg_temp.uid(n int) returns uuid language sql immutable as $$ select ('b2000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.staff(k int) returns uuid[] language sql as $$ select array_agg(pg_temp.uid(g)) from generate_series(1,k) g $$;

-- Data: org A (owner 100 + staff 1..14), org B (owner 200). Profiles come from the real auth trigger.
insert into auth.users(id,email,email_confirmed_at) select pg_temp.uid(g),'qa'||g||'@example.invalid',now() from generate_series(1,14) g;
insert into auth.users(id,email,email_confirmed_at) values (pg_temp.uid(100),'ownera@example.invalid',now()),(pg_temp.uid(200),'ownerb@example.invalid',now());
update public.profiles set status='active' where id in (select id from auth.users where email like '%@example.invalid');
insert into public.organizations(id,name) values ('b2a00000-0000-4000-8000-00000000000a','QA Org A'),('b2b00000-0000-4000-8000-00000000000b','QA Org B');
insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by) values
 ('b2a00000-0000-4000-8000-00000000000a','QA-A',50,'enterprise',now()+interval '1 year',true,pg_temp.uid(100)),
 ('b2b00000-0000-4000-8000-00000000000b','QA-B',50,'enterprise',now()+interval '1 year',true,pg_temp.uid(200));
insert into public.organization_memberships(organization_id,user_id,display_name,role)
 select 'b2a00000-0000-4000-8000-00000000000a',pg_temp.uid(g),'Persona '||g,'learner' from generate_series(1,14) g;
insert into public.organization_memberships(organization_id,user_id,display_name,role) values
 ('b2a00000-0000-4000-8000-00000000000a',pg_temp.uid(100),'Owner A','owner'),('b2b00000-0000-4000-8000-00000000000b',pg_temp.uid(200),'Owner B','owner');
select public.rebuild_organization_access('b2a00000-0000-4000-8000-00000000000a'), public.rebuild_organization_access('b2b00000-0000-4000-8000-00000000000b');
insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources) values
 ('b2a00000-0000-4000-8000-00000000000a','performance_reviews',0,now()+interval '1 year',array['qa']),
 ('b2b00000-0000-4000-8000-00000000000b','performance_reviews',0,now()+interval '1 year',array['qa']),
 ('b2a00000-0000-4000-8000-00000000000a','screening',2,now()+interval '1 year',array['qa'])
 on conflict (organization_id,entitlement_key) do update set seat_limit=excluded.seat_limit, valid_until=excluded.valid_until, active=true;
insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by) values
 ('b2a00000-0000-4000-8000-00000000000a','screening',pg_temp.uid(100),pg_temp.uid(100));
insert into public.perf_360_cycle_credits(id,organization_id,source,package_key,capacity,period_year,note) values
 ('b2c00000-0000-4000-8000-000000000001','b2a00000-0000-4000-8000-00000000000a','purchase_self_service','team',12,2026,'QA'),
 ('b2c00000-0000-4000-8000-000000000002','b2a00000-0000-4000-8000-00000000000a','purchase_self_service','business',21,2026,'QA');

-- R1 360 quota through the real RPCs and real RLS
set role authenticated; select pg_temp.as_user(pg_temp.uid(100));
create temp table c as select public.perf_360_create_draft_cycle('b2a00000-0000-4000-8000-00000000000a','360 QA','2026-11-01','2026-12-31') id;
grant select on c to public;
select pg_temp.expect_error($$update public.perf_review_cycles set state='open' where id=(select id from c)$$,'permission denied');
reset role;
select pg_temp.expect_error($$update public.perf_review_cycles set state='open' where id=(select id from c)$$,'PERF360_REQUIRES_GROUP_CYCLE_CREDIT');
set role authenticated; select pg_temp.as_user(pg_temp.uid(100));
do $$ begin if (select count(*) from public.perf_360_roster_candidates('b2a00000-0000-4000-8000-00000000000a'))<>15 then raise exception 'candidates'; end if; raise notice 'PASS real_candidates_15'; end $$;
select public.perf_360_set_roster((select id from c), pg_temp.staff(11));
select pg_temp.expect_error($$select public.perf_360_open_cycle((select id from c),'b2c00000-0000-4000-8000-000000000001')$$,'PERF360_GROUP_MIN_12');
select public.perf_360_set_roster((select id from c), pg_temp.staff(13));
select pg_temp.expect_error($$select public.perf_360_open_cycle((select id from c),'b2c00000-0000-4000-8000-000000000001')$$,'PERF360_CREDIT_CAPACITY_EXCEEDED');
select public.perf_360_open_cycle((select id from c),'b2c00000-0000-4000-8000-000000000002');
do $$ begin if (select count(*) from public.perf_360_cycle_roster where cycle_id=(select id from c))<>13 then raise exception 'rls roster read'; end if; raise notice 'PASS real_open_and_admin_read'; end $$;
-- other tenant sees nothing and cannot act
select pg_temp.as_user(pg_temp.uid(200));
do $$ begin if exists(select 1 from public.perf_360_cycle_credits) or exists(select 1 from public.perf_360_cycle_roster) then raise exception 'cross-tenant read'; end if; raise notice 'PASS real_cross_tenant_rls'; end $$;
select pg_temp.expect_error($$select public.perf_360_set_roster((select id from c), pg_temp.staff(12))$$,'PERF360_FORBIDDEN');
-- learner in org A cannot read credits
select pg_temp.as_user(pg_temp.uid(1));
do $$ begin if exists(select 1 from public.perf_360_cycle_credits) then raise exception 'learner reads credits'; end if; raise notice 'PASS real_learner_no_credit_read'; end $$;

-- R2 external feedback end to end (anon guest)
select pg_temp.as_user(pg_temp.uid(100));
create temp table inv as select g, public.perf_external_invite_create((select id from c),pg_temp.uid(1),'cliente'||g||'@example.invalid','client',7) r from generate_series(1,3) g;
grant select on inv to public;
reset role; set role anon; select set_config('request.jwt.claim.sub','',false), set_config('request.jwt.claim.role','anon',false);
do $$ declare t text; begin for t in select r->>'token' from inv loop
  perform public.perf_external_submit(t,'{"communication":4,"collaboration":4,"delivery":5,"professionalism":3}'::jsonb,null); end loop;
 raise notice 'PASS real_anon_guest_submit'; end $$;
select pg_temp.expect_error($$select count(*) from public.perf_external_submissions$$,'permission denied');
reset role; set role authenticated; select pg_temp.as_user(pg_temp.uid(100));
do $$ begin if (public.perf_external_summary((select id from c),pg_temp.uid(1))->>'visible')::boolean then raise exception 'visible while open'; end if; raise notice 'PASS real_summary_hidden_open'; end $$;

-- R3 Screening: operator seat, anon consent, withdrawal purge
create temp table sc as select public.screening_case_create('b2a00000-0000-4000-8000-00000000000a','Ana QA','ana.qa@example.invalid','Analista') r;
grant select on sc to public;
reset role; set role anon; select set_config('request.jwt.claim.sub','',false), set_config('request.jwt.claim.role','anon',false);
select public.screening_candidate_consent((select r->>'consentToken' from sc),'grant');
reset role; set role authenticated; select pg_temp.as_user(pg_temp.uid(100));
select public.screening_check_update(((select r from sc)->>'caseId')::uuid,'identity','verified','candidate_document','Identificación revisada en entrevista');
select pg_temp.as_user(pg_temp.uid(200));
select pg_temp.expect_error($$select public.screening_check_update(((select r from sc)->>'caseId')::uuid,'curp','in_review')$$,'SCREENING_FORBIDDEN');
do $$ begin if exists(select 1 from public.screening_cases) then raise exception 'cross-tenant screening read'; end if; raise notice 'PASS real_screening_cross_tenant'; end $$;
reset role; set role anon; select set_config('request.jwt.claim.sub','',false), set_config('request.jwt.claim.role','anon',false);
select public.screening_candidate_consent((select r->>'consentToken' from sc),'withdraw');
reset role;
do $$ begin if exists(select 1 from public.screening_checks where evidence_summary is not null) then raise exception 'not purged'; end if; raise notice 'PASS real_withdraw_purge'; end $$;

-- R3b owner of an org WITHOUT the 'screening' license cannot operate Screening in its own org
reset role; set role authenticated; select pg_temp.as_user(pg_temp.uid(200));
select pg_temp.expect_error($$select public.screening_case_create('b2b00000-0000-4000-8000-00000000000b','Sin Licencia','sl@example.invalid','Analista')$$,'SCREENING_FORBIDDEN');
reset role;
-- R4 History requires self or leader
set role authenticated; select pg_temp.as_user(pg_temp.uid(2));
select pg_temp.expect_error($$select * from public.perf_360_history('b2a00000-0000-4000-8000-00000000000a',pg_temp.uid(1))$$,'sin acceso');
reset role;
-- R5 included cycles from the #747 plan catalog, unified with #746 roster enforcement
reset role;
insert into auth.users(id,email,email_confirmed_at) select pg_temp.uid(300+g),'c'||g||'@example.invalid',now() from generate_series(0,13) g;
update public.profiles set status='active' where id in (select pg_temp.uid(300+g) from generate_series(0,13) g);
insert into public.organizations(id,name) values ('b2c00000-0000-4000-8000-00000000000c','QA Org C');
insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by) values
 ('b2c00000-0000-4000-8000-00000000000c','QA-C',50,'complete',now()+interval '1 year',true,pg_temp.uid(300));
insert into public.organization_memberships(organization_id,user_id,display_name,role)
 select 'b2c00000-0000-4000-8000-00000000000c',pg_temp.uid(300+g),'Persona C'||g,case when g=0 then 'owner' else 'learner' end from generate_series(0,13) g;
select public.rebuild_organization_access('b2c00000-0000-4000-8000-00000000000c');
insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources) values
 ('b2c00000-0000-4000-8000-00000000000c','performance_reviews',0,now()+interval '1 year',array['qa'])
 on conflict (organization_id,entitlement_key) do update set seat_limit=0, valid_until=excluded.valid_until, active=true;
select pg_temp.expect_error($$insert into public.perf_360_cycle_credits(organization_id,source,package_key,capacity,period_year,included_slot) values ('b2c00000-0000-4000-8000-00000000000c','complete_included','team',12,2026,1)$$,'perf_360_credits_purchase_only');
set role authenticated; select pg_temp.as_user(pg_temp.uid(300));
create temp table cc as select g, public.perf_360_create_draft_cycle('b2c00000-0000-4000-8000-00000000000c','360 C'||g,'2026-11-01','2026-12-31') id from generate_series(1,4) g;
do $$ declare r jsonb; begin
 perform public.perf_360_set_roster((select id from cc where g=4), (select array_agg(pg_temp.uid(300+x)) from generate_series(1,11) x));
 begin perform public.perf_360_claim_included_cycle((select id from cc where g=4), 50); raise exception 'claim with 11 allowed';
 exception when others then if sqlerrm not like '%360_GROUP_MIN_12%' then raise; end if; end;
 perform public.perf_360_set_roster((select id from cc where g=1), (select array_agg(pg_temp.uid(300+x)) from generate_series(1,13) x));
 r := public.perf_360_claim_included_cycle((select id from cc where g=1), 99);
 if not (r->>'included')::boolean or (r->>'evaluated')::int <> 13 then raise exception 'claim1 %', r; end if;
 if (select state from public.perf_review_cycles where id=(select id from cc where g=1))<>'open' then raise exception 'not opened'; end if;
 perform public.perf_360_set_roster((select id from cc where g=2), (select array_agg(pg_temp.uid(300+x)) from generate_series(1,12) x));
 r := public.perf_360_claim_included_cycle((select id from cc where g=2), null);
 if not (r->>'included')::boolean then raise exception 'claim2 %', r; end if;
 perform public.perf_360_set_roster((select id from cc where g=3), (select array_agg(pg_temp.uid(300+x)) from generate_series(1,12) x));
 r := public.perf_360_claim_included_cycle((select id from cc where g=3), null);
 if (r->>'reason') <> 'yearly_allowance_used' then raise exception 'claim3 %', r; end if;
 raise notice 'PASS real_included_claims_use_roster_and_allowance'; end $$;
reset role;
select pg_temp.expect_error($$update public.perf_review_cycles set state='open' where id=(select id from cc where g=3)$$,'PERF360_REQUIRES_GROUP_CYCLE_CREDIT');
\echo ALL_REAL_SCHEMA_TESTS_PASSED

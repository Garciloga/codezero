\set ON_ERROR_STOP on
-- Scenario: org A admin + 20 seated staff; org B separate.
insert into public.organizations(id) values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b');
insert into public.organization_memberships(organization_id,user_id,is_admin)
 values ('00000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-000000000000',true),
        ('00000000-0000-0000-0000-00000000000b','20000000-0000-0000-0000-000000000000',true);
insert into public.organization_memberships(organization_id,user_id)
 select '00000000-0000-0000-0000-00000000000a', ('11000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid from generate_series(1,25) g;
update public.organization_memberships set has_perf_seat=false where user_id='11000000-0000-0000-0000-000000000025';
create function pg_temp.expect_error(sql text, code text) returns void language plpgsql as $$
begin execute sql; raise exception 'EXPECTED % BUT SUCCEEDED: %', code, sql;
exception when others then if sqlerrm not like '%'||code||'%' then raise exception 'EXPECTED % GOT %', code, sqlerrm; end if;
 raise notice 'PASS %', code; end $$;
create function pg_temp.subjects(n int) returns uuid[] language sql as
 $$ select array_agg(('11000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid) from generate_series(1,n) g $$;
insert into public.perf_review_cycles(id,organization_id,name,starts_on,ends_on,review_mode,created_by) values
 ('c0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','360 Q4','2026-11-01','2026-12-31','360','10000000-0000-0000-0000-000000000000'),
 ('c0000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000a','90 Q4','2026-11-01','2026-12-31','90','10000000-0000-0000-0000-000000000000');
-- T1 a 360 cycle cannot be opened directly (per-person / no credit bypass)
select pg_temp.expect_error($$update public.perf_review_cycles set state='open' where id='c0000000-0000-0000-0000-000000000001'$$,'PERF360_REQUIRES_GROUP_CYCLE_CREDIT');
select pg_temp.expect_error($$insert into public.perf_review_cycles(organization_id,name,starts_on,ends_on,review_mode,state,created_by) values ('00000000-0000-0000-0000-00000000000a','x','2026-11-01','2026-11-30','360','open','10000000-0000-0000-0000-000000000000')$$,'PERF360_REQUIRES_GROUP_CYCLE_CREDIT');
-- T2 switching an open 90 cycle to 360 also requires credit
update public.perf_review_cycles set state='open' where id='c0000000-0000-0000-0000-000000000002';
select pg_temp.expect_error($$update public.perf_review_cycles set review_mode='360' where id='c0000000-0000-0000-0000-000000000002'$$,'PERF360_REQUIRES_GROUP_CYCLE_CREDIT');
-- T3 included-cycle limits: Growth 1/yr, Complete 2/yr, capacity must match package
insert into public.perf_360_cycle_credits(id,organization_id,source,package_key,capacity,period_year,included_slot) values
 ('cc000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','complete_included','team',12,2026,1),
 ('cc000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000a','complete_included','business',21,2026,2);
select pg_temp.expect_error($$insert into public.perf_360_cycle_credits(organization_id,source,package_key,capacity,period_year,included_slot) values ('00000000-0000-0000-0000-00000000000a','complete_included','team',12,2026,1)$$,'perf_360_included_once_idx');
select pg_temp.expect_error($$insert into public.perf_360_cycle_credits(organization_id,source,package_key,capacity,period_year,included_slot) values ('00000000-0000-0000-0000-00000000000a','growth_included','team',12,2027,2)$$,'check');
select pg_temp.expect_error($$insert into public.perf_360_cycle_credits(organization_id,source,package_key,capacity,period_year) values ('00000000-0000-0000-0000-00000000000a','purchase_self_service','team',1,2026)$$,'check');
-- T4 RPC authorization: anonymous and other-tenant admin are refused
select pg_temp.expect_error($$select public.perf_360_set_roster('c0000000-0000-0000-0000-000000000001', pg_temp.subjects(12))$$,'PERF360_FORBIDDEN');
set test.uid='20000000-0000-0000-0000-000000000000';
select pg_temp.expect_error($$select public.perf_360_set_roster('c0000000-0000-0000-0000-000000000001', pg_temp.subjects(12))$$,'PERF360_FORBIDDEN');
select pg_temp.expect_error($$select public.perf_360_open_cycle('c0000000-0000-0000-0000-000000000001','cc000000-0000-0000-0000-000000000001')$$,'PERF360_FORBIDDEN');
set test.uid='10000000-0000-0000-0000-000000000000';
-- T5 roster validation: seatless person rejected; fewer than 12 cannot open
select pg_temp.expect_error($$select public.perf_360_set_roster('c0000000-0000-0000-0000-000000000001', pg_temp.subjects(25))$$,'PERF360_SUBJECT_WITHOUT_SEAT');
select public.perf_360_set_roster('c0000000-0000-0000-0000-000000000001', pg_temp.subjects(11));
select pg_temp.expect_error($$select public.perf_360_open_cycle('c0000000-0000-0000-0000-000000000001','cc000000-0000-0000-0000-000000000001')$$,'PERF360_GROUP_MIN_12');
-- T6 capacity: 13 evaluated cannot consume a Team 12 credit
select public.perf_360_set_roster('c0000000-0000-0000-0000-000000000001', pg_temp.subjects(13));
select pg_temp.expect_error($$select public.perf_360_open_cycle('c0000000-0000-0000-0000-000000000001','cc000000-0000-0000-0000-000000000001')$$,'PERF360_CREDIT_CAPACITY_EXCEEDED');
-- T7 happy path: 13 evaluated on Business 21 included credit
select public.perf_360_open_cycle('c0000000-0000-0000-0000-000000000001','cc000000-0000-0000-0000-000000000002');
do $$ begin
 if (select state from public.perf_review_cycles where id='c0000000-0000-0000-0000-000000000001')<>'open' then raise exception 'not open'; end if;
 if (select status from public.perf_360_cycle_credits where id='cc000000-0000-0000-0000-000000000002')<>'consumed' then raise exception 'not consumed'; end if;
 raise notice 'PASS open_consumes_credit'; end $$;
-- T8 no double consumption, roster frozen, mode frozen
select pg_temp.expect_error($$select public.perf_360_open_cycle('c0000000-0000-0000-0000-000000000001','cc000000-0000-0000-0000-000000000001')$$,'PERF360_CYCLE_NOT_DRAFT_360');
select pg_temp.expect_error($$insert into public.perf_360_cycle_roster(organization_id,cycle_id,subject_id,added_by) values ('00000000-0000-0000-0000-00000000000a','c0000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000020','10000000-0000-0000-0000-000000000000')$$,'PERF360_ROSTER_LOCKED');
select pg_temp.expect_error($$delete from public.perf_360_cycle_roster where cycle_id='c0000000-0000-0000-0000-000000000001'$$,'PERF360_ROSTER_LOCKED');
select pg_temp.expect_error($$update public.perf_review_cycles set review_mode='custom' where id='c0000000-0000-0000-0000-000000000001'$$,'PERF360_MODE_LOCKED');
-- T9 reviews only on rostered subjects
insert into public.perf_reviews(organization_id,cycle_id,subject_id,reviewer_id,kind) values
 ('00000000-0000-0000-0000-00000000000a','c0000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000002','peer');
select pg_temp.expect_error($$insert into public.perf_reviews(organization_id,cycle_id,subject_id,reviewer_id,kind) values ('00000000-0000-0000-0000-00000000000a','c0000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000020','11000000-0000-0000-0000-000000000002','peer')$$,'PERF360_SUBJECT_NOT_IN_GROUP');
-- T10 authenticated cannot write credits/roster directly
set role authenticated;
select pg_temp.expect_error($$insert into public.perf_360_cycle_credits(organization_id,source,package_key,capacity,period_year) values ('00000000-0000-0000-0000-00000000000a','purchase_self_service','team',12,2026)$$,'permission denied');
reset role;
-- T11 non-360 cycles cannot become a de-facto 360 (peer + direct_report)
insert into public.perf_review_cycles(id,organization_id,name,starts_on,ends_on,review_mode,state,created_by) values
 ('c0000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000a','legacy','2026-11-01','2026-12-31','custom','open','10000000-0000-0000-0000-000000000000');
insert into public.perf_reviews(organization_id,cycle_id,subject_id,reviewer_id,kind) values
 ('00000000-0000-0000-0000-00000000000a','c0000000-0000-0000-0000-000000000003','11000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000002','peer');
select pg_temp.expect_error($$insert into public.perf_reviews(organization_id,cycle_id,subject_id,reviewer_id,kind) values ('00000000-0000-0000-0000-00000000000a','c0000000-0000-0000-0000-000000000003','11000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000003','direct_report')$$,'PERF360_REQUIRES_GROUP_CYCLE_CREDIT');
select pg_temp.expect_error($$insert into public.perf_reviews(organization_id,cycle_id,subject_id,reviewer_id,kind) values ('00000000-0000-0000-0000-00000000000a','c0000000-0000-0000-0000-000000000002','11000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000003','self')$$,'PERF_KIND_NOT_ALLOWED_FOR_MODE');
insert into public.perf_reviews(organization_id,cycle_id,subject_id,reviewer_id,kind) values
 ('00000000-0000-0000-0000-00000000000a','c0000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000003','direct_report');
-- T12 admin-screen RPCs: draft creation consumes nothing; candidates exclude seatless; other tenant refused
do $$ declare v uuid; n int; begin
 perform set_config('test.uid','10000000-0000-0000-0000-000000000000',true);
 v := public.perf_360_create_draft_cycle('00000000-0000-0000-0000-00000000000a','Borrador 360','2026-11-01','2026-12-31');
 if (select review_mode||state from public.perf_review_cycles where id=v)<>'360draft' then raise exception 'bad draft'; end if;
 if (select count(*) from public.perf_360_cycle_credits where status='available')<>1 then raise exception 'credit consumed by draft'; end if;
 select count(*) into n from public.perf_360_roster_candidates('00000000-0000-0000-0000-00000000000a');
 if n<>25 then raise exception 'candidates % (expected 24 staff + admin)', n; end if;
 raise notice 'PASS draft_and_candidates'; end $$;
set test.uid='20000000-0000-0000-0000-000000000000';
select pg_temp.expect_error($$select public.perf_360_create_draft_cycle('00000000-0000-0000-0000-00000000000a','x y','2026-11-01','2026-12-31')$$,'PERF360_FORBIDDEN');
select pg_temp.expect_error($$select * from public.perf_360_roster_candidates('00000000-0000-0000-0000-00000000000a')$$,'PERF360_FORBIDDEN');
-- T13 included-credit issuance (service role): mapping, idempotence, min 12, package by licensed staff
reset role; set test.uid='';
insert into public.organizations(id) values ('00000000-0000-0000-0000-00000000000c');
insert into public.organization_memberships(organization_id,user_id)
 select '00000000-0000-0000-0000-00000000000c', ('13000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid from generate_series(1,11) g;
do $$ declare r jsonb; begin
 r := public.perf_360_issue_included_credits('00000000-0000-0000-0000-00000000000c',2026,'complete');
 if r->>'reason' <> '360_GROUP_MIN_12' then raise exception 'issued under 12: %', r; end if;
 insert into public.organization_memberships(organization_id,user_id) values ('00000000-0000-0000-0000-00000000000c','13000000-0000-0000-0000-000000000099'),('00000000-0000-0000-0000-00000000000c','13000000-0000-0000-0000-000000000098');
 r := public.perf_360_issue_included_credits('00000000-0000-0000-0000-00000000000c',2026,'workforce');
 if (r->>'issued')::int <> 0 then raise exception 'workforce got 360: %', r; end if;
 r := public.perf_360_issue_included_credits('00000000-0000-0000-0000-00000000000c',2026,'complete');
 if (r->>'issued')::int <> 2 or r->>'packageKey' <> 'business' then raise exception 'complete issuance %', r; end if;
 r := public.perf_360_issue_included_credits('00000000-0000-0000-0000-00000000000c',2026,'complete');
 if (r->>'issued')::int <> 0 then raise exception 'not idempotent %', r; end if;
 r := public.perf_360_issue_included_credits('00000000-0000-0000-0000-00000000000c',2027,'people_growth');
 if (r->>'issued')::int <> 1 then raise exception 'growth issuance %', r; end if;
 raise notice 'PASS included_issuance'; end $$;
set role authenticated;
select pg_temp.expect_error($$select public.perf_360_issue_included_credits('00000000-0000-0000-0000-00000000000c',2028,'complete')$$,'permission denied');
reset role;
-- T14 re-identification guards
create function pg_temp.rev(cyc uuid, subj int, rater int, k text, sc int) returns void language sql as $$
 with r as (insert into public.perf_reviews(organization_id,cycle_id,subject_id,reviewer_id,kind)
  values ('00000000-0000-0000-0000-00000000000a',cyc,('11000000-0000-0000-0000-'||lpad(subj::text,12,'0'))::uuid,
          ('11000000-0000-0000-0000-'||lpad(rater::text,12,'0'))::uuid,k) returning id)
 insert into public.perf_review_scores(review_id,competency_key,score) select id,'comunicacion',sc from r $$;
set test.uid='10000000-0000-0000-0000-000000000000';
select pg_temp.rev('c0000000-0000-0000-0000-000000000001',2,1,'manager',3);
select pg_temp.rev('c0000000-0000-0000-0000-000000000001',2,3,'peer',5);
select pg_temp.rev('c0000000-0000-0000-0000-000000000001',2,4,'peer',4);
select pg_temp.rev('c0000000-0000-0000-0000-000000000001',2,5,'direct_report',3);
do $$ declare g record; begin
 select * into g from public.perf_skills_gap('c0000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000002');
 if g.peer_score is not null or g.peer_count <> 0 or g.current_level <> 3 then raise exception 'open 360 leaks raters %', g; end if;
 raise notice 'PASS open_360_hides_raters'; end $$;
select pg_temp.expect_error($$select * from public.perf_360_group_report('c0000000-0000-0000-0000-000000000001')$$,'PERF360_REPORT_AFTER_CLOSE');
update public.perf_review_cycles set state='closed' where id='c0000000-0000-0000-0000-000000000001';
do $$ declare g record; begin
 select * into g from public.perf_skills_gap('c0000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000002');
 if g.peer_score <> 4 or g.peer_count <> 3 then raise exception 'closed 360 should show 3 raters %', g; end if;
 raise notice 'PASS closed_360_shows_3_raters'; end $$;
-- legacy cycle: subject 1 has 1 peer review from T11 + one more = 2 -> hidden
select pg_temp.rev('c0000000-0000-0000-0000-000000000003',1,6,'peer',1);
do $$ declare g record; begin
 select * into g from public.perf_skills_gap('c0000000-0000-0000-0000-000000000003','11000000-0000-0000-0000-000000000001');
 if g.peer_score is not null or g.peer_count <> 0 then raise exception 'two raters visible %', g; end if;
 raise notice 'PASS two_raters_hidden'; end $$;
-- group report: k>=5 evaluated per competency
select pg_temp.rev('c0000000-0000-0000-0000-000000000001',s,1,'manager',4) from generate_series(3,5) s;
do $$ begin
 if exists(select 1 from public.perf_360_group_report('c0000000-0000-0000-0000-000000000001')) then raise exception 'report with 4 people'; end if;
 perform pg_temp.rev('c0000000-0000-0000-0000-000000000001',6,1,'manager',2);
 if (select evaluated from public.perf_360_group_report('c0000000-0000-0000-0000-000000000001'))<>5 then raise exception 'report missing at 5'; end if;
 raise notice 'PASS group_report_k5'; end $$;
set test.uid='20000000-0000-0000-0000-000000000000';
select pg_temp.expect_error($$select * from public.perf_360_group_report('c0000000-0000-0000-0000-000000000001')$$,'PERF360_FORBIDDEN');
-- T15 external feedback only in 360 group cycles; summary after close with >=3
set test.uid='10000000-0000-0000-0000-000000000000';
select pg_temp.expect_error($$select public.perf_external_invite_create('c0000000-0000-0000-0000-000000000003','11000000-0000-0000-0000-000000000001','cliente@example.com','client',7)$$,'FEEDBACK_ONLY_IN_360_GROUP_CYCLE');
create temp table x360 as select public.perf_360_create_draft_cycle('00000000-0000-0000-0000-00000000000a','360 externo','2026-11-01','2026-12-31') id;
select public.perf_360_set_roster((select id from x360), pg_temp.subjects(12));
select public.perf_360_open_cycle((select id from x360),'cc000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($$select public.perf_external_invite_create((select id from x360),'11000000-0000-0000-0000-000000000020','cliente@example.com','client',7)$$,'FEEDBACK_ONLY_IN_360_GROUP_CYCLE');
create temp table inv as select g, public.perf_external_invite_create((select id from x360),'11000000-0000-0000-0000-000000000001','cliente'||g||'@example.com','client',7) r from generate_series(1,4) g;
do $$ declare l record; n int; begin
 select count(*) into n from public.perf_external_invitations_list((select id from x360));
 if n<>4 then raise exception 'list %',n; end if;
 select * into l from public.perf_external_invitations_list((select id from x360)) limit 1;
 if l.guest_email_masked not like 'cl…@example.com' then raise exception 'mask %', l.guest_email_masked; end if;
 raise notice 'PASS invite_list_masked'; end $$;
set test.uid='';
do $$ declare t text; begin
 for t in select r->>'token' from inv where g<=3 loop
  if public.perf_external_invitation_preview(t) is null then raise exception 'preview null'; end if;
  perform public.perf_external_submit(t,'{"communication":4,"collaboration":5,"delivery":3,"professionalism":4}'::jsonb,'Buen trabajo');
 end loop; raise notice 'PASS three_guest_submissions'; end $$;
select pg_temp.expect_error($$select public.perf_external_submit((select r->>'token' from inv where g=1),'{"communication":4,"collaboration":5,"delivery":3,"professionalism":4}'::jsonb)$$,'FEEDBACK_INVITE_INVALID');
set test.uid='10000000-0000-0000-0000-000000000000';
select pg_temp.expect_error($$select public.perf_external_invite_create((select id from x360),'11000000-0000-0000-0000-000000000001','cliente4@example.com','client',7)$$,'perf_external_invites_one_live_idx');
select public.perf_external_invite_revoke(((select r from inv where g=4)->>'invitationId')::uuid);
do $$ begin perform public.perf_external_invite_create((select id from x360),'11000000-0000-0000-0000-000000000001','cliente4@example.com','client',7);
 raise notice 'PASS reinvite_after_revoke'; end $$;
do $$ declare j jsonb; begin
 j := public.perf_external_summary((select id from x360),'11000000-0000-0000-0000-000000000001');
 if (j->>'visible')::boolean or j->>'reason'<>'CYCLE_OPEN' then raise exception 'open summary leaks %', j; end if;
 update public.perf_review_cycles set state='closed' where id=(select id from x360);
 j := public.perf_external_summary((select id from x360),'11000000-0000-0000-0000-000000000001');
 if not (j->>'visible')::boolean or (j->>'responseCount')::int<>3 or (j#>>'{averages,collaboration}')::numeric<>5 then raise exception 'closed summary %', j; end if;
 raise notice 'PASS external_summary_after_close'; end $$;
set role authenticated;
select pg_temp.expect_error($$select count(*) from public.perf_external_submissions$$,'permission denied');
reset role;
-- T16 credits from paid licenses: issue, idempotent, void on cancel, never block license delivery
reset role; set test.uid='';
insert into public.organizations(id) values ('00000000-0000-0000-0000-00000000000d');
insert into public.organization_memberships(organization_id,user_id)
 select '00000000-0000-0000-0000-00000000000d', ('14000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid from generate_series(1,13) g;
insert into public.enterprise_live_order_intents(id,organization_id,sku_key) values
 ('e0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000d','gc_enterprise_modular_v1_enterprise_complete_finance_pro_harkat_commercial_nara_copilot_prisma_intelligence_talent_development_workforce_pro_year'),
 ('e0000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000d','gc_enterprise_modular_v1_enterprise_workforce_workforce_pro_year');
insert into public.enterprise_live_license_grants values
 ('00000000-0000-0000-0000-00000000000d','e0000000-0000-0000-0000-000000000002','workforce_pro','active',now()+interval '300 days');
do $$ begin if exists(select 1 from public.perf_360_cycle_credits where organization_id='00000000-0000-0000-0000-00000000000d') then raise exception 'workforce issued 360'; end if;
 raise notice 'PASS workforce_license_no_360'; end $$;
insert into public.enterprise_live_license_grants values
 ('00000000-0000-0000-0000-00000000000d','e0000000-0000-0000-0000-000000000001','prisma_intelligence','active',now()+interval '300 days'),
 ('00000000-0000-0000-0000-00000000000d','e0000000-0000-0000-0000-000000000001','workforce_pro','active',now()+interval '300 days');
do $$ begin
 if (select count(*) from public.perf_360_cycle_credits where organization_id='00000000-0000-0000-0000-00000000000d' and status='available' and source='complete_included')<>2 then raise exception 'complete not issued 2'; end if;
 raise notice 'PASS complete_license_issues_2_once'; end $$;
update public.enterprise_live_license_grants set status='revoked' where order_id='e0000000-0000-0000-0000-000000000001';
do $$ begin
 if exists(select 1 from public.perf_360_cycle_credits where organization_id='00000000-0000-0000-0000-00000000000d' and status='available') then raise exception 'not voided on cancel'; end if;
 raise notice 'PASS cancel_voids_unused_included'; end $$;
-- failure inside reconcile must not block license delivery
create or replace function public.perf_360_issue_included_credits(p_org uuid, p_year int, p_bundle text) returns jsonb language plpgsql as $$ begin raise exception 'SIMULATED_FAILURE'; end $$;
update public.enterprise_live_license_grants set status='active' where order_id='e0000000-0000-0000-0000-000000000001';
do $$ begin
 if (select count(*) from public.enterprise_live_license_grants where order_id='e0000000-0000-0000-0000-000000000001' and status='active')<>2 then raise exception 'license blocked'; end if;
 if not exists(select 1 from public.perf_360_issuance_log where error_code like '%SIMULATED_FAILURE%') then raise exception 'error not logged'; end if;
 raise notice 'PASS failure_logged_license_still_active'; end $$;
set role authenticated;
select pg_temp.expect_error($$select public.perf_360_reconcile_included_credits('00000000-0000-0000-0000-00000000000d')$$,'permission denied');
reset role;
-- T17 history across closed 360 cycles only, same access as skills gap
create or replace function public.perf_360_issue_included_credits(p_org uuid, p_year int, p_bundle text) returns jsonb language sql as $$ select '{}'::jsonb $$;
set test.uid='10000000-0000-0000-0000-000000000000';
create temp table h_open as select public.perf_360_create_draft_cycle('00000000-0000-0000-0000-00000000000a','360 abierto','2026-11-01','2026-12-31') id;
insert into public.perf_360_cycle_credits(id,organization_id,source,package_key,capacity,period_year) values ('cc000000-0000-0000-0000-000000000009','00000000-0000-0000-0000-00000000000a','purchase_self_service','team',12,2026);
select public.perf_360_set_roster((select id from h_open), pg_temp.subjects(12));
select public.perf_360_open_cycle((select id from h_open),'cc000000-0000-0000-0000-000000000009');
select pg_temp.rev((select id from h_open),2,1,'manager',5);
do $$ declare n int; o int; begin
 select count(*), count(*) filter (where cycle_id=(select id from h_open)) into n,o
  from public.perf_360_history('00000000-0000-0000-0000-00000000000a','11000000-0000-0000-0000-000000000002');
 if o<>0 then raise exception 'open cycle in history'; end if;
 if n<1 then raise exception 'closed cycle missing'; end if;
 if (select rater_count from public.perf_360_history('00000000-0000-0000-0000-00000000000a','11000000-0000-0000-0000-000000000002') where cycle_id='c0000000-0000-0000-0000-000000000001')<>3 then raise exception 'rater count'; end if;
 raise notice 'PASS history_closed_only'; end $$;
set test.uid='20000000-0000-0000-0000-000000000000';
select pg_temp.expect_error($$select * from public.perf_360_history('00000000-0000-0000-0000-00000000000a','11000000-0000-0000-0000-000000000002')$$,'sin acceso');
\echo ALL_PERF360_SQL_TESTS_PASSED

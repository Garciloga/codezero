-- Unify 360 group-cycle commercial control after merging PR #747 (main) with PR #746.
-- Source of truth for INCLUDED cycles: commercial_plan_catalog + perf_360_included_cycle_claims (#747).
-- Source of truth for PURCHASED cycles: perf_360_cycle_credits (#746, service-role only).
-- A 360 cycle opens ONLY through one of those two paths, both counting the real roster (12..100
-- people with an active performance seat). The caller-supplied evaluated count is ignored.
begin;

-- 1) Retire #746's plan-included credit issuance (superseded by #747 claims; never in production).
--    Idempotent so environments that already applied it (QA) are cleaned up too.
drop trigger if exists perf_360_on_license_grant on public.enterprise_live_license_grants;
drop function if exists codezero_private.perf_360_on_license_grant();
drop function if exists public.perf_360_reconcile_included_credits(uuid,text);
drop function if exists codezero_private.perf_360_paid_bundle(uuid);
drop function if exists public.perf_360_issue_included_credits(uuid,int,text);
drop table if exists public.perf_360_issuance_log;
update public.perf_360_cycle_credits set status = 'void', note = 'Reemplazado por ciclos incluidos del catálogo de planes'
 where status = 'available' and source in ('growth_included','complete_included');
alter table public.perf_360_cycle_credits drop constraint if exists perf_360_credits_purchase_only;
alter table public.perf_360_cycle_credits add constraint perf_360_credits_purchase_only
 check (source in ('purchase_self_service','purchase_managed') or status = 'void') not valid;

-- 2) Opening guard: backed by a consumed purchased credit OR an included-cycle claim.
create or replace function codezero_private.perf_360_cycle_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare backed boolean;
begin
 backed := exists(select 1 from public.perf_360_cycle_credits where consumed_by_cycle = coalesce(new.id, old.id) and status = 'consumed')
        or exists(select 1 from public.perf_360_included_cycle_claims where cycle_id = coalesce(new.id, old.id));
 if tg_op = 'UPDATE' and old.review_mode = '360' and new.review_mode <> '360' and backed then
   raise exception 'PERF360_MODE_LOCKED' using errcode='42501'; end if;
 if new.review_mode = '360' and new.state = 'open'
    and (tg_op = 'INSERT' or old.state is distinct from 'open' or old.review_mode <> '360')
    and not backed then
   raise exception 'PERF360_REQUIRES_GROUP_CYCLE_CREDIT' using errcode='42501'; end if;
 return new;
end $$;

-- Roster is frozen once a credit or an included claim backs the cycle.
create or replace function codezero_private.perf_360_roster_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_cycle uuid := coalesce(new.cycle_id, old.cycle_id);
begin
 if exists(select 1 from public.perf_360_cycle_credits where consumed_by_cycle = v_cycle)
    or exists(select 1 from public.perf_360_included_cycle_claims where cycle_id = v_cycle) then
   raise exception 'PERF360_ROSTER_LOCKED' using errcode='42501'; end if;
 return coalesce(new, old);
end $$;

-- 3) Included claim: counts the real seated roster, requires a draft 360 cycle and opens it.
--    p_evaluated is kept for API compatibility with #747 screens and ignored.
create or replace function public.perf_360_claim_included_cycle(p_cycle uuid, p_evaluated integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; k public.organization_contracts; p public.commercial_plan_catalog;
 v_year smallint; v_used int; v_id uuid; v_n int; v_total int;
begin
 select * into c from public.perf_review_cycles where id = p_cycle for update;
 if not found or not codezero_private.perf_is_org_admin(c.organization_id) or not codezero_private.perf_active_member(c.organization_id)
 then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
 if c.review_mode <> '360' then return jsonb_build_object('included',false,'reason','not_360'); end if;
 if exists(select 1 from public.perf_360_included_cycle_claims where cycle_id = p_cycle)
 then return jsonb_build_object('included',true,'charge',false,'reason','already_claimed'); end if;
 if c.state <> 'draft' then return jsonb_build_object('included',false,'reason','cycle_not_draft'); end if;
 select count(*) into v_total from public.perf_360_cycle_roster where cycle_id = p_cycle;
 select count(*) into v_n from public.perf_360_cycle_roster r
  join public.organization_memberships m on m.organization_id = r.organization_id and m.user_id = r.subject_id and m.active
  where r.cycle_id = p_cycle and codezero_private.org_module_access(c.organization_id, r.subject_id, 'performance_reviews');
 if v_n <> v_total then return jsonb_build_object('included',false,'reason','subject_without_seat'); end if;
 if v_n < 12 then raise exception '360_GROUP_MIN_12' using errcode='22023'; end if;
 if v_n > 100 then return jsonb_build_object('included',false,'reason','over_100_multiple_cycles'); end if;
 select * into k from public.organization_contracts where organization_id = c.organization_id and active and valid_until > now();
 if not found then return jsonb_build_object('included',false,'reason','no_active_contract'); end if;
 select * into p from public.commercial_plan_catalog where plan_key = k.plan_name;
 if not found or p.included_360_cycles_per_year = 0 then return jsonb_build_object('included',false,'reason','plan_without_included_cycles'); end if;
 if v_n > k.seat_limit then return jsonb_build_object('included',false,'reason','evaluated_exceed_licensed_seats'); end if;
 v_year := extract(year from c.starts_on)::smallint;
 perform 1 from public.organizations where id = c.organization_id for update;
 select count(*) into v_used from public.perf_360_included_cycle_claims where organization_id = c.organization_id and plan_year = v_year;
 if v_used >= p.included_360_cycles_per_year then return jsonb_build_object('included',false,'reason','yearly_allowance_used','used',v_used); end if;
 insert into public.perf_360_included_cycle_claims(organization_id,cycle_id,plan_key,plan_year,evaluated_count,claimed_by)
 values (c.organization_id, p_cycle, p.plan_key, v_year, v_n, auth.uid()) returning id into v_id;
 update public.perf_review_cycles set state = 'open', includes_peers = true where id = p_cycle;
 return jsonb_build_object('included',true,'charge',false,'claimId',v_id,'evaluated',v_n,
   'remaining',p.included_360_cycles_per_year - v_used - 1);
end $$;
revoke all on function public.perf_360_claim_included_cycle(uuid,integer) from public,anon,authenticated;
grant execute on function public.perf_360_claim_included_cycle(uuid,integer) to authenticated;

-- 4) Purchased path keeps its own function but must not be combined with an included claim.
create or replace function public.perf_360_open_cycle(p_cycle uuid, p_credit uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; k public.perf_360_cycle_credits; v_n int;
begin
 select * into c from public.perf_review_cycles where id = p_cycle for update;
 if not found or not codezero_private.perf_is_org_admin(c.organization_id)
    or not codezero_private.perf_active_member(c.organization_id) then
   raise exception 'PERF360_FORBIDDEN' using errcode='42501'; end if;
 if c.review_mode <> '360' or c.state <> 'draft' then
   raise exception 'PERF360_CYCLE_NOT_DRAFT_360' using errcode='22023'; end if;
 select * into k from public.perf_360_cycle_credits
  where id = p_credit and organization_id = c.organization_id for update;
 if not found or k.status <> 'available' or k.source not in ('purchase_self_service','purchase_managed') then
   raise exception 'PERF360_CREDIT_UNAVAILABLE' using errcode='22023'; end if;
 if k.period_year <> extract(year from c.starts_on)::int then
   raise exception 'PERF360_CREDIT_PERIOD_MISMATCH' using errcode='22023'; end if;
 select count(*) into v_n from public.perf_360_cycle_roster r
  join public.organization_memberships m on m.organization_id = r.organization_id and m.user_id = r.subject_id and m.active
  where r.cycle_id = p_cycle
    and codezero_private.org_module_access(c.organization_id, r.subject_id, 'performance_reviews');
 if v_n < 12 then raise exception 'PERF360_GROUP_MIN_12' using errcode='22023'; end if;
 if v_n <> (select count(*) from public.perf_360_cycle_roster where cycle_id = p_cycle) then
   raise exception 'PERF360_SUBJECT_WITHOUT_SEAT' using errcode='22023'; end if;
 if v_n > k.capacity then raise exception 'PERF360_CREDIT_CAPACITY_EXCEEDED' using errcode='22023'; end if;
 update public.perf_360_cycle_credits set status='consumed', consumed_by_cycle=p_cycle, consumed_at=now() where id = k.id;
 update public.perf_review_cycles set state='open', includes_peers=true where id = p_cycle;
 return jsonb_build_object('cycleId',p_cycle,'packageKey',k.package_key,'capacity',k.capacity,'evaluated',v_n,'source',k.source);
end $$;
commit;

-- PASO 1 · parte 5 de 7 · Pegar COMPLETO en el SQL Editor de garciloga-qa (NO codezero) y ejecutar.
-- Debe terminar sin error. Luego la parte 6.

-- Garciloga 360 plan catalog in the database (owner approved the catalog and proposal prices,
-- 2026-11-20). Contracts may now name Core/Workforce/Growth/Complete. Legacy starter/pro/enterprise
-- contracts keep their rights untouched. This migration does NOT change commercial_recompute and
-- does NOT grant entitlements by itself: wiring plan rights into recompute and Stripe Test checkout
-- is a separate, tested step. Included 360 cycles are consumed through a ledger that makes a
-- double charge impossible (one claim per cycle, yearly allowance per plan).
begin;

alter table public.organization_contracts drop constraint if exists organization_contracts_plan_name_check;
alter table public.organization_contracts add constraint organization_contracts_plan_name_check
 check (plan_name in ('starter','pro','enterprise','empresa_free','core','workforce','growth','complete'));

create table if not exists public.commercial_plan_catalog (
 plan_key text primary key check (plan_key ~ '^[a-z_]{2,40}$'),
 audience text not null check (audience in ('personal','company')),
 label text not null,
 inherits text references public.commercial_plan_catalog(plan_key),
 review_modes text[] not null default '{}',
 included_360_cycles_per_year smallint not null default 0 check (included_360_cycles_per_year between 0 and 12),
 proposed_annual_monthly_mxn numeric(10,2) not null check (proposed_annual_monthly_mxn >= 0),
 proposed_monthly_mxn numeric(10,2) not null check (proposed_monthly_mxn >= 0),
 min_seats smallint not null default 0,
 status text not null default 'approved_not_billable' check (status in ('approved_not_billable','billable','retired')),
 updated_at timestamptz not null default now()
);
create table if not exists public.commercial_plan_entitlements (
 plan_key text not null references public.commercial_plan_catalog(plan_key) on delete cascade,
 entitlement_key text not null check (entitlement_key ~ '^[a-z_]{2,40}$'),
 primary key (plan_key,entitlement_key)
);

insert into public.commercial_plan_catalog(plan_key,audience,label,inherits,review_modes,included_360_cycles_per_year,proposed_annual_monthly_mxn,proposed_monthly_mxn,min_seats) values
 ('personal_free','personal','Personal Free',null,'{}',0,0,0,0),
 ('personal_aprende','personal','Personal Aprende','personal_free','{}',0,29,39,0),
 ('personal_profesional','personal','Personal Profesional','personal_aprende','{}',0,59,79,0),
 ('empresa_free','company','Empresa Free',null,'{}',0,0,0,0),
 ('core','company','Core','empresa_free','{90}',0,19,25,5),
 ('workforce','company','Workforce','core','{90,180}',0,29,39,5),
 ('growth','company','Growth','workforce','{90,180,360}',1,45,59,5),
 ('complete','company','Complete 360°','growth','{90,180,270,360}',2,59,79,5)
on conflict (plan_key) do update set label=excluded.label,inherits=excluded.inherits,review_modes=excluded.review_modes,
 included_360_cycles_per_year=excluded.included_360_cycles_per_year,proposed_annual_monthly_mxn=excluded.proposed_annual_monthly_mxn,
 proposed_monthly_mxn=excluded.proposed_monthly_mxn,min_seats=excluded.min_seats,updated_at=now();

insert into public.commercial_plan_entitlements(plan_key,entitlement_key) values
 ('personal_free','learning'),('personal_aprende','academy'),
 ('core','time_off'),('core','time_tracking'),('core','performance_reviews'),('core','screening'),
 ('growth','learning'),('growth','academy'),('growth','talent')
on conflict do nothing;

alter table public.commercial_plan_catalog enable row level security;
alter table public.commercial_plan_entitlements enable row level security;
revoke all on public.commercial_plan_catalog,public.commercial_plan_entitlements from public,anon,authenticated;
grant select on public.commercial_plan_catalog,public.commercial_plan_entitlements to authenticated;
drop policy if exists commercial_plan_catalog_read on public.commercial_plan_catalog;
create policy commercial_plan_catalog_read on public.commercial_plan_catalog for select to authenticated using (true);
drop policy if exists commercial_plan_entitlements_read on public.commercial_plan_entitlements;
create policy commercial_plan_entitlements_read on public.commercial_plan_entitlements for select to authenticated using (true);

-- Effective entitlements of a plan, inheritance included.
create or replace function public.commercial_plan_effective_entitlements(p_plan text)
returns text[] language sql stable security invoker set search_path='' as $$
 with recursive up as (
  select plan_key,inherits from public.commercial_plan_catalog where plan_key=p_plan
  union all select c.plan_key,c.inherits from public.commercial_plan_catalog c join up on c.plan_key=up.inherits
 ) select coalesce(array_agg(distinct e.entitlement_key order by e.entitlement_key),'{}')
   from up join public.commercial_plan_entitlements e on e.plan_key=up.plan_key
$$;
grant execute on function public.commercial_plan_effective_entitlements(text) to authenticated;

-- Included 360 cycle ledger: one row per claimed cycle; the unique cycle_id makes double consumption impossible.
create table if not exists public.perf_360_included_cycle_claims (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 cycle_id uuid not null unique,
 plan_key text not null references public.commercial_plan_catalog(plan_key),
 plan_year smallint not null,
 evaluated_count smallint not null check (evaluated_count between 12 and 100),
 claimed_by uuid not null,
 claimed_at timestamptz not null default now(),
 foreign key (organization_id,cycle_id) references public.perf_review_cycles(organization_id,id) on delete cascade,
 foreign key (organization_id,claimed_by) references public.organization_memberships(organization_id,user_id)
);
create index if not exists perf_360_claims_org_year_idx on public.perf_360_included_cycle_claims(organization_id,plan_year);
alter table public.perf_360_included_cycle_claims enable row level security;
revoke all on public.perf_360_included_cycle_claims from public,anon,authenticated;
grant select on public.perf_360_included_cycle_claims to authenticated;
drop policy if exists perf_360_claims_admin_read on public.perf_360_included_cycle_claims;
create policy perf_360_claims_admin_read on public.perf_360_included_cycle_claims for select to authenticated
 using (codezero_private.perf_is_org_admin(organization_id));

-- Claim an included 360 cycle. Never charges; when the plan does not cover it the caller gets a
-- reason and the UI must quote a group package instead. Fail-closed on any missing data.
create or replace function public.perf_360_claim_included_cycle(p_cycle uuid,p_evaluated integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; k public.organization_contracts; p public.commercial_plan_catalog;
 v_year smallint := extract(year from now())::smallint; v_used int; v_id uuid;
begin
 select * into c from public.perf_review_cycles where id=p_cycle for update;
 if not found or not codezero_private.perf_is_org_admin(c.organization_id) or not codezero_private.perf_active_member(c.organization_id)
 then raise exception 'FEEDBACK_FORBIDDEN' using errcode='42501'; end if;
 if c.review_mode<>'360' then return jsonb_build_object('included',false,'reason','not_360'); end if;
 if p_evaluated is null or p_evaluated < 12 then raise exception '360_GROUP_MIN_12' using errcode='22023'; end if;
 if p_evaluated > 100 then return jsonb_build_object('included',false,'reason','over_100_multiple_cycles'); end if;
 if exists(select 1 from public.perf_360_included_cycle_claims where cycle_id=p_cycle)
 then return jsonb_build_object('included',true,'charge',false,'reason','already_claimed'); end if;
 select * into k from public.organization_contracts where organization_id=c.organization_id and active and valid_until>now();
 if not found then return jsonb_build_object('included',false,'reason','no_active_contract'); end if;
 select * into p from public.commercial_plan_catalog where plan_key=k.plan_name;
 if not found or p.included_360_cycles_per_year=0 then return jsonb_build_object('included',false,'reason','plan_without_included_cycles'); end if;
 if p_evaluated > k.seat_limit then return jsonb_build_object('included',false,'reason','evaluated_exceed_licensed_seats'); end if;
 perform 1 from public.organizations where id=c.organization_id for update;
 select count(*) into v_used from public.perf_360_included_cycle_claims where organization_id=c.organization_id and plan_year=v_year;
 if v_used >= p.included_360_cycles_per_year then return jsonb_build_object('included',false,'reason','yearly_allowance_used','used',v_used); end if;
 insert into public.perf_360_included_cycle_claims(organization_id,cycle_id,plan_key,plan_year,evaluated_count,claimed_by)
 values(c.organization_id,p_cycle,p.plan_key,v_year,p_evaluated,auth.uid()) returning id into v_id;
 return jsonb_build_object('included',true,'charge',false,'claimId',v_id,'remaining',p.included_360_cycles_per_year-v_used-1);
end $$;
revoke all on function public.perf_360_claim_included_cycle(uuid,integer) from public,anon,authenticated;
grant execute on function public.perf_360_claim_included_cycle(uuid,integer) to authenticated;
commit;

-- People Intelligence 360°: whole-team cycle quota.
-- 360° is NEVER sold or opened per individual: a 360 cycle opens only by consuming one
-- group-cycle credit (Team 12 / Business 21 / Corporate 45 / Enterprise 100) with a
-- locked roster of 12..capacity evaluated people holding an active performance seat.
-- Credits are granted only by service role (internal billing/ops); no Stripe here.
begin;

create table if not exists public.perf_360_cycle_credits (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 source text not null check (source in ('growth_included','complete_included','purchase_self_service','purchase_managed')),
 package_key text not null check (package_key in ('team','business','corporate','enterprise')),
 capacity int not null,
 period_year int not null check (period_year between 2026 and 2100),
 included_slot int,
 status text not null default 'available' check (status in ('available','consumed','void')),
 consumed_by_cycle uuid unique,
 consumed_at timestamptz,
 note text check (char_length(note) <= 300),
 created_at timestamptz not null default now(),
 unique (organization_id,id),
 check (capacity = case package_key when 'team' then 12 when 'business' then 21
                     when 'corporate' then 45 else 100 end),
 -- Included cycles: Growth 1/year, Complete 2/year. Never billed twice.
 check ((source = 'growth_included' and included_slot = 1)
     or (source = 'complete_included' and included_slot in (1,2))
     or (source like 'purchase_%' and included_slot is null)),
 check ((status = 'consumed') = (consumed_by_cycle is not null and consumed_at is not null)),
 foreign key (organization_id,consumed_by_cycle)
   references public.perf_review_cycles(organization_id,id) on delete restrict
);
create unique index if not exists perf_360_included_once_idx
 on public.perf_360_cycle_credits(organization_id,period_year,included_slot)
 where included_slot is not null and status <> 'void';

create table if not exists public.perf_360_cycle_roster (
 organization_id uuid not null,
 cycle_id uuid not null,
 subject_id uuid not null,
 added_by uuid not null,
 added_at timestamptz not null default now(),
 primary key (cycle_id,subject_id),
 foreign key (organization_id,cycle_id) references public.perf_review_cycles(organization_id,id) on delete cascade,
 foreign key (organization_id,subject_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);

alter table public.perf_360_cycle_credits enable row level security;
alter table public.perf_360_cycle_roster enable row level security;
revoke all on public.perf_360_cycle_credits, public.perf_360_cycle_roster from public,anon,authenticated;
grant select on public.perf_360_cycle_credits, public.perf_360_cycle_roster to authenticated;
drop policy if exists perf_360_credits_admin_read on public.perf_360_cycle_credits;
create policy perf_360_credits_admin_read on public.perf_360_cycle_credits for select to authenticated
 using (codezero_private.perf_is_org_admin(organization_id) and codezero_private.perf_active_member(organization_id));
drop policy if exists perf_360_roster_admin_read on public.perf_360_cycle_roster;
create policy perf_360_roster_admin_read on public.perf_360_cycle_roster for select to authenticated
 using (codezero_private.perf_is_org_admin(organization_id) and codezero_private.perf_active_member(organization_id));

-- Guard 1: a 360 cycle can be open only while a consumed credit backs it; mode is frozen afterwards.
create or replace function codezero_private.perf_360_cycle_guard()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op = 'UPDATE' and old.review_mode = '360' and new.review_mode <> '360'
    and exists(select 1 from public.perf_360_cycle_credits where consumed_by_cycle = old.id) then
   raise exception 'PERF360_MODE_LOCKED' using errcode='42501'; end if;
 if new.review_mode = '360' and new.state = 'open'
    and (tg_op = 'INSERT' or old.state is distinct from 'open' or old.review_mode <> '360')
    and not exists(select 1 from public.perf_360_cycle_credits
                   where consumed_by_cycle = new.id and status = 'consumed') then
   raise exception 'PERF360_REQUIRES_GROUP_CYCLE_CREDIT' using errcode='42501'; end if;
 return new;
end $$;
drop trigger if exists perf_360_cycle_guard on public.perf_review_cycles;
create trigger perf_360_cycle_guard before insert or update of state, review_mode on public.perf_review_cycles
 for each row execute function codezero_private.perf_360_cycle_guard();

-- Guard 2: roster is frozen once the cycle has consumed a credit.
create or replace function codezero_private.perf_360_roster_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_cycle uuid := coalesce(new.cycle_id, old.cycle_id);
begin
 if exists(select 1 from public.perf_360_cycle_credits where consumed_by_cycle = v_cycle) then
   raise exception 'PERF360_ROSTER_LOCKED' using errcode='42501'; end if;
 return coalesce(new, old);
end $$;
drop trigger if exists perf_360_roster_guard on public.perf_360_cycle_roster;
create trigger perf_360_roster_guard before insert or update or delete on public.perf_360_cycle_roster
 for each row execute function codezero_private.perf_360_roster_guard();

-- Guard 3: in a 360 cycle reviews may only target rostered (enabled) people.
create or replace function codezero_private.perf_360_review_subject_guard()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.perf_review_cycles c where c.id = new.cycle_id and c.review_mode = '360')
    and not exists(select 1 from public.perf_360_cycle_roster r
                   where r.cycle_id = new.cycle_id and r.subject_id = new.subject_id) then
   raise exception 'PERF360_SUBJECT_NOT_IN_GROUP' using errcode='42501'; end if;
 return new;
end $$;
drop trigger if exists perf_360_review_subject_guard on public.perf_reviews;
create trigger perf_360_review_subject_guard before insert or update of subject_id, cycle_id on public.perf_reviews
 for each row execute function codezero_private.perf_360_review_subject_guard();

-- Admin sets the full roster of a draft 360 cycle in one call (replaces previous draft roster).
create or replace function public.perf_360_set_roster(p_cycle uuid, p_subjects uuid[])
returns int language plpgsql security definer set search_path='' as $$
declare c public.perf_review_cycles; v_n int;
begin
 select * into c from public.perf_review_cycles where id = p_cycle for update;
 if not found or not codezero_private.perf_is_org_admin(c.organization_id)
    or not codezero_private.perf_active_member(c.organization_id) then
   raise exception 'PERF360_FORBIDDEN' using errcode='42501'; end if;
 if c.review_mode <> '360' or c.state <> 'draft' then
   raise exception 'PERF360_CYCLE_NOT_DRAFT_360' using errcode='22023'; end if;
 select count(distinct s) into v_n from unnest(coalesce(p_subjects,'{}'::uuid[])) s;
 if v_n > 100 then raise exception 'PERF360_OVER_100_REQUIRES_MULTIPLE_CYCLES' using errcode='22023'; end if;
 if exists(select 1 from unnest(p_subjects) s where not exists(
      select 1 from public.organization_memberships m
      where m.organization_id = c.organization_id and m.user_id = s and m.active)
    or not codezero_private.org_module_access(c.organization_id, s, 'performance_reviews')) then
   raise exception 'PERF360_SUBJECT_WITHOUT_SEAT' using errcode='22023'; end if;
 delete from public.perf_360_cycle_roster where cycle_id = p_cycle;
 insert into public.perf_360_cycle_roster(organization_id,cycle_id,subject_id,added_by)
 select distinct c.organization_id, p_cycle, s, auth.uid() from unnest(p_subjects) s;
 return v_n;
end $$;

-- Admin opens a 360 cycle: consumes exactly one credit whose capacity covers the roster (>=12).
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
 if not found or k.status <> 'available' then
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
 update public.perf_360_cycle_credits set status='consumed', consumed_by_cycle=p_cycle, consumed_at=now()
  where id = k.id;
 update public.perf_review_cycles set state='open', includes_peers=true where id = p_cycle;
 return jsonb_build_object('cycleId',p_cycle,'packageKey',k.package_key,'capacity',k.capacity,
   'evaluated',v_n,'source',k.source);
end $$;

revoke all on function public.perf_360_set_roster(uuid,uuid[]) from public,anon,authenticated;
revoke all on function public.perf_360_open_cycle(uuid,uuid) from public,anon,authenticated;
revoke all on function codezero_private.perf_360_cycle_guard() from public,anon,authenticated;
revoke all on function codezero_private.perf_360_roster_guard() from public,anon,authenticated;
revoke all on function codezero_private.perf_360_review_subject_guard() from public,anon,authenticated;
grant execute on function public.perf_360_set_roster(uuid,uuid[]) to authenticated;
grant execute on function public.perf_360_open_cycle(uuid,uuid) to authenticated;
commit;

-- Harkat Customer 360: direct, voluntary quarterly customer CSAT/NPS.
-- Respondents are active organization members; only anonymous aggregates leave the data layer.
-- No external messages, no contact imports, no inferred responses, no billing.
begin;

create table if not exists public.crm_customer_pulse_responses (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 period_start date not null,
 csat smallint not null check(csat between 1 and 5),
 nps smallint not null check(nps between 0 and 10),
 privacy_notice_version text not null check(privacy_notice_version='2026-11-customer-pulse-v1'),
 consented_at timestamptz not null default now(),
 submitted_at timestamptz not null default now(),
 constraint crm_customer_pulse_one_per_quarter unique (organization_id,user_id,period_start)
);
create index if not exists crm_customer_pulse_org_period_idx
 on public.crm_customer_pulse_responses(organization_id,period_start);
alter table public.crm_customer_pulse_responses enable row level security;
revoke all on public.crm_customer_pulse_responses from public,anon,authenticated;
grant select,insert,delete on public.crm_customer_pulse_responses to service_role;
comment on table public.crm_customer_pulse_responses is
 'Voluntary authenticated user ratings. Only privacy-thresholded aggregate exposed in Customer 360. No free text.';

create or replace function public.crm_submit_customer_pulse(
 p_org uuid,p_user uuid,p_csat integer,p_nps integer,p_notice_version text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_period date; v_id uuid;
begin
 if p_org is null or p_user is null
   or p_csat is null or p_csat not between 1 and 5
   or p_nps is null or p_nps not between 0 and 10
   or p_notice_version is distinct from '2026-11-customer-pulse-v1'
 then raise exception 'INVALID_CUSTOMER_PULSE'; end if;
 if not exists(select 1 from public.organizations o
   join public.organization_memberships m on m.organization_id=o.id
   where o.id=p_org and o.active=true and m.user_id=p_user and m.active=true)
 then raise exception 'NOT_AN_ACTIVE_ORGANIZATION_MEMBER'; end if;
 v_period:=date_trunc('quarter',now() at time zone 'America/Mexico_City')::date;
 insert into public.crm_customer_pulse_responses(
  organization_id,user_id,period_start,csat,nps,privacy_notice_version
 ) values(p_org,p_user,v_period,p_csat,p_nps,p_notice_version)
 on conflict(organization_id,user_id,period_start) do nothing
 returning id into v_id;
 if v_id is null then raise exception 'CUSTOMER_PULSE_ALREADY_SUBMITTED'; end if;
 return jsonb_build_object('submitted',true,'period_start',v_period);
end $$;
revoke all on function public.crm_submit_customer_pulse(uuid,uuid,integer,integer,text) from public,anon,authenticated;
grant execute on function public.crm_submit_customer_pulse(uuid,uuid,integer,integer,text) to service_role;

-- User-authorized withdrawal for the current quarter; no raw survey data copied elsewhere.
create or replace function public.crm_withdraw_customer_pulse(p_org uuid,p_user uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_period date; v_deleted integer;
begin
 if p_org is null or p_user is null then raise exception 'INVALID_CUSTOMER_PULSE'; end if;
 v_period:=date_trunc('quarter',now() at time zone 'America/Mexico_City')::date;
 delete from public.crm_customer_pulse_responses r
 where r.organization_id=p_org and r.user_id=p_user and r.period_start=v_period;
 get diagnostics v_deleted=row_count;
 return jsonb_build_object('withdrawn',v_deleted>0,'period_start',v_period);
end $$;
revoke all on function public.crm_withdraw_customer_pulse(uuid,uuid) from public,anon,authenticated;
grant execute on function public.crm_withdraw_customer_pulse(uuid,uuid) to service_role;

-- Aggregate-only reader: disclosure suppression for cohorts under three, no response rows.
create or replace function public.crm_customer_pulse_summary(p_account uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with customer as(
  select a.organization_id
  from public.crm_accounts a
  where a.id=p_account and a.stage='won' and a.organization_id is not null
 ),
 period as(select date_trunc('quarter',now() at time zone 'America/Mexico_City')::date start_date),
 sampled as(
  select r.csat,r.nps from public.crm_customer_pulse_responses r
  join customer c on c.organization_id=r.organization_id
  cross join period p where r.period_start=p.start_date
 ),
 stats as(
  select count(*)::integer responses,
   round(avg(csat)::numeric,2) avg_csat,
   count(*) filter(where nps>=9)::integer promoters,
   count(*) filter(where nps<=6)::integer detractors
  from sampled
 )
 select jsonb_build_object(
  'period_start',p.start_date,
  'responses',s.responses,
  'minimum_responses',3,
  'threshold_met',s.responses>=3,
  'csat_average',case when s.responses>=3 then s.avg_csat else null end,
  'nps_score',case when s.responses>=3
    then round((s.promoters-s.detractors)::numeric*100/s.responses)::integer else null end
 ) from customer c cross join period p cross join stats s
$$;
revoke all on function public.crm_customer_pulse_summary(uuid) from public,anon,authenticated;
grant execute on function public.crm_customer_pulse_summary(uuid) to service_role;

commit;

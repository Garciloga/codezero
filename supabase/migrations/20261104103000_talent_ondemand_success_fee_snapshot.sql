-- Owner-verified placement snapshot for HeadHunting success fees. No Stripe operations.
begin;
alter table public.talent_od_placements
 add column if not exists salary_monthly_cents bigint,
 add column if not exists fee_net_cents bigint,
 add column if not exists fee_percentage numeric(5,2),
 add column if not exists fee_currency text,
 add column if not exists quote_hash text,
 add column if not exists hire_evidence text;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='talent_od_placement_finance_snapshot') then
  alter table public.talent_od_placements add constraint talent_od_placement_finance_snapshot check(
   salary_monthly_cents between 100 and 5000000000
   and fee_net_cents>0
   and fee_percentage between 1 and 40
   and fee_currency='MXN'
   and quote_hash ~ '^[a-f0-9]{64}$'
   and char_length(hire_evidence) between 20 and 1500
  ) not valid;
 end if;
end $$;
-- Do not permit direct reads of placement/profile identifiers after revoked consent.
revoke select on public.talent_od_placements from authenticated;
drop policy if exists talent_od_placements_read on public.talent_od_placements;

create or replace function public.talent_od_verify_success_fee_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
declare r public.talent_od_requests;q public.talent_od_quotes;
begin
 select * into r from public.talent_od_requests where id=new.request_id for update;
 if not found or r.service<>'headhunting_success' or r.status not in ('shortlist','interviews') then
  raise exception 'TALENT_OD_NOT_HEADHUNTING_OR_NOT_READY';end if;
 select * into q from public.talent_od_quotes where request_id=r.id and state='accepted';
 if not found or q.model<>'success_percentage' or q.currency<>'MXN' or
  q.quote_hash is null or new.quote_hash<>q.quote_hash or
  new.fee_percentage<>q.percentage then
  raise exception 'TALENT_OD_SUCCESS_FEE_QUOTE_MISMATCH';end if;
 if new.fee_net_cents <> round(new.salary_monthly_cents*12*q.percentage/100)::bigint then
  raise exception 'TALENT_OD_SUCCESS_FEE_AMOUNT_MISMATCH';end if;
 if r.salary_min is not null and new.salary_monthly_cents<r.salary_min*100 then
  raise exception 'TALENT_OD_SALARY_OUTSIDE_BRIEF';end if;
 if r.salary_max is not null and new.salary_monthly_cents>r.salary_max*100 then
  raise exception 'TALENT_OD_SALARY_OUTSIDE_BRIEF';end if;
 if new.invoice_status<>'review' or new.stripe_invoice_id is not null then
  raise exception 'TALENT_OD_INVOICE_MUST_START_IN_REVIEW';end if;
 if not exists(
  select 1 from public.talent_od_profiles p
   join public.talent_od_candidate_invites i on i.id=p.invitation_id and i.request_id=p.request_id
   where p.id=new.profile_id and p.request_id=r.id and i.status='accepted'
    and i.revoked_at is null and i.consent_expires_at>now()
 ) then raise exception 'TALENT_OD_PLACEMENT_CONSENT_REQUIRED';end if;
 return new;
end $$;
drop trigger if exists talent_od_verify_success_fee_v1 on public.talent_od_placements;
create trigger talent_od_verify_success_fee_v1 before insert on public.talent_od_placements
 for each row execute function public.talent_od_verify_success_fee_v1();
revoke all on function public.talent_od_verify_success_fee_v1() from public,anon,authenticated;
grant execute on function public.talent_od_verify_success_fee_v1() to service_role;
commit;

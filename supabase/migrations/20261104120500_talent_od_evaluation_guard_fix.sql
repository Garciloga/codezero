-- Correct trigger functions: a trigger function cannot invoke another trigger function with PERFORM.
begin;
create or replace function public.talent_od_evaluation_response_guard_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
declare i public.talent_od_evaluation_invites;
begin
 if not exists(
  select 1 from public.talent_od_requests r
   join public.talent_od_payments p on p.request_id=r.id
   where r.id=new.request_id and r.service='talent_per_use'
    and r.status in ('accepted','sourcing','shortlist','interviews')
    and p.purpose='talent_per_use' and p.status='paid'
 ) then raise exception 'TALENT_OD_PAID_EVALUATION_REQUIRED';end if;
 select * into i from public.talent_od_evaluation_invites
  where id=new.invite_id and request_id=new.request_id for update;
 if not found or i.status<>'accepted' or i.accepted_by is distinct from new.candidate_user_id
    or i.consent_expires_at<=now() or
    not exists(select 1 from public.talent_od_exercises e
      where e.request_id=new.request_id and e.state='published')
 then raise exception 'TALENT_OD_EVALUATION_CONSENT_REQUIRED';end if;
 return new;
end $$;
create or replace function public.talent_od_evaluation_review_guard_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not exists(
  select 1 from public.talent_od_requests r
   join public.talent_od_payments p on p.request_id=r.id
   where r.id=new.request_id and r.service='talent_per_use'
    and r.status in ('accepted','sourcing','shortlist','interviews')
    and p.purpose='talent_per_use' and p.status='paid'
 ) then raise exception 'TALENT_OD_PAID_EVALUATION_REQUIRED';end if;
 if not exists(
  select 1 from public.talent_od_evaluation_responses r
   join public.talent_od_evaluation_invites i on i.id=r.invite_id and i.request_id=r.request_id
   where r.id=new.response_id and r.request_id=new.request_id
    and i.status='accepted' and i.revoked_at is null and i.consent_expires_at>now()
 ) then raise exception 'TALENT_OD_EVALUATION_REVOKED';end if;
 return new;
end $$;
revoke all on function public.talent_od_evaluation_response_guard_v1() from public,anon,authenticated;
revoke all on function public.talent_od_evaluation_review_guard_v1() from public,anon,authenticated;
grant execute on function public.talent_od_evaluation_response_guard_v1() to service_role;
grant execute on function public.talent_od_evaluation_review_guard_v1() to service_role;
commit;

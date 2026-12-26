-- Monthly opportunity module. Only the server can reserve checkouts or grant paid access.
alter table public.account_addons add column if not exists paid_until timestamptz;
create table if not exists public.opportunity_checkout_reservations(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 operation_id uuid not null default gen_random_uuid(),
 amount_cents integer not null check(amount_cents in (4800,6000)),
 expires_at timestamptz not null
);
alter table public.opportunity_checkout_reservations enable row level security;
revoke all on public.opportunity_checkout_reservations from anon,authenticated;
grant select,insert,update on public.opportunity_checkout_reservations to service_role;
create or replace function public.reserve_opportunity_checkout(p_user uuid,p_amount integer)
returns jsonb language plpgsql security invoker set search_path=public as $$
declare result public.opportunity_checkout_reservations;
begin
 if p_amount not in (4800,6000) then raise exception 'INVALID_PRICE';end if;
 insert into public.opportunity_checkout_reservations(user_id,amount_cents,expires_at)
 values(p_user,p_amount,now()+interval '35 minutes')
 on conflict(user_id) do update set operation_id=gen_random_uuid(),amount_cents=excluded.amount_cents,expires_at=excluded.expires_at
 where opportunity_checkout_reservations.expires_at<now();
 select * into result from public.opportunity_checkout_reservations where user_id=p_user;
 return to_jsonb(result);
end $$;
revoke all on function public.reserve_opportunity_checkout(uuid,integer) from public,anon,authenticated;
grant execute on function public.reserve_opportunity_checkout(uuid,integer) to service_role;
update public.addons set status='active' where key='opportunities';

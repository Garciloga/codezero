alter table public.organization_team_grants add column can_offboard boolean not null default false;
create table public.company_departures (
 id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations,
 actor_id uuid not null references auth.users,target_id uuid not null references auth.users,successor_id uuid not null references auth.users,
 request_id uuid not null,fingerprint text not null,effective_at timestamptz not null,time_zone text not null,
 reason text not null check(reason='VOLUNTARY_RESIGNATION'),note text check(length(note)<=500),
 disposition text not null check(disposition in ('release_at_renewal','reserve')),
 state text not null default 'scheduled' check(state in ('scheduled','effective','cancelled','attention')),
 version integer not null default 1,handoff_confirmed_at timestamptz not null default now(),created_at timestamptz not null default now(),processed_at timestamptz,
 unique(organization_id,actor_id,request_id)
);
create unique index departure_active_target on public.company_departures(organization_id,target_id) where state in ('scheduled','attention');
create index departure_due_idx on public.company_departures(effective_at) where state in ('scheduled','attention');
create index departure_actor_idx on public.company_departures(actor_id);
create index departure_target_idx on public.company_departures(target_id);
create index departure_successor_idx on public.company_departures(successor_id);
create table public.company_reserved_seats (
 id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations,
 departure_id uuid not null unique references public.company_departures,target_id uuid not null references auth.users,
 state text not null check(state in ('reserved','release_pending','applied','reassigned')),
 version integer not null default 1,request_id uuid,request_action text,request_fingerprint text,invitation_id uuid references public.organization_invitations,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index reserved_seats_org_idx on public.company_reserved_seats(organization_id,state);
create index reserved_seats_target_idx on public.company_reserved_seats(target_id);
create index reserved_seats_invitation_idx on public.company_reserved_seats(invitation_id);
create table public.company_renewal_jobs (
 organization_id uuid primary key references public.organizations,revision integer not null default 1,
 subscription_id text,target_period_end timestamptz not null,contracted_seats integer not null,desired_seats integer not null,
 state text not null default 'pending' check(state in ('pending','syncing','scheduled','attention','reconciled')),
 provider_schedule_id text,provider_invoice_id text,last_error text,lease uuid,lease_until timestamptz,
 next_attempt_at timestamptz not null default now(),attempts integer not null default 0,updated_at timestamptz not null default now()
);
create index renewal_jobs_pending_idx on public.company_renewal_jobs(next_attempt_at) where state in ('pending','syncing');
do $$declare t text;begin foreach t in array array['company_departures','company_reserved_seats','company_renewal_jobs'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
end loop;end$$;
create function public.company_can_offboard(p_org uuid,p_actor uuid,p_target uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and
 (m.role in ('owner','admin') or (m.role in ('manager','supervisor') and exists(select 1 from public.organization_team_grants g join public.organization_team_members t on t.organization_id=g.organization_id and t.team_id=g.team_id where g.organization_id=p_org and g.user_id=p_actor and g.can_offboard and t.user_id=p_target))))
 and not exists(select 1 from public.company_departures d where d.organization_id=p_org and d.target_id=p_actor and d.state in ('scheduled','attention','effective') and d.effective_at<=now());
$$;
-- Only this narrowly scoped predicate bypasses RLS: it reveals the caller's own access state.
create function codezero_private.departure_access_allowed(p_org uuid) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.company_departures d where d.organization_id=p_org and d.target_id=(select auth.uid()) and d.state in ('scheduled','attention','effective') and d.effective_at<=now());
$$;
revoke all on function codezero_private.departure_access_allowed(uuid) from public,anon;
grant execute on function codezero_private.departure_access_allowed(uuid) to authenticated;
create policy departure_access on codezero_private.organization_access as restrictive for select to authenticated using(codezero_private.departure_access_allowed(organization_id));
create or replace function public.company_learning_plan(p_actor uuid,p_org uuid) returns text language sql stable security invoker set search_path='' as $$
 select c.plan_name from public.organization_contracts c join public.organization_memberships m on m.organization_id=c.organization_id join public.organizations o on o.id=c.organization_id join public.profiles p on p.id=m.user_id
 where m.user_id=p_actor and m.active and o.active and p.status='active' and c.active and c.valid_until>now() and (p_org is null or c.organization_id=p_org)
 and not exists(select 1 from public.company_departures d where d.organization_id=c.organization_id and d.target_id=p_actor and d.state in ('scheduled','attention','effective') and d.effective_at<=now())
 order by case c.plan_name when 'enterprise' then 3 when 'pro' then 2 else 1 end desc limit 1;
$$;
-- Reserved seats continue to count as paid occupied capacity until reassigned or reconciled.
create or replace function public.company_seat_usage(p_org uuid) returns integer language sql stable security invoker set search_path='' as $$
 select (select count(*) from public.organization_memberships where organization_id=p_org and active)::integer+
 (select count(distinct i.email) from public.organization_invitations i where i.organization_id=p_org and i.accepted_at is null and i.revoked_at is null and i.expires_at>now() and not exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.active and codezero_private.company_verified_email(m.user_id)=i.email))::integer+
 (select count(*) from public.company_reserved_seats r where r.organization_id=p_org and r.state in ('reserved','release_pending'))::integer;
$$;
create function public.refresh_company_renewal(p_org uuid) returns void language plpgsql security invoker set search_path='' as $$
declare c public.organization_contracts;pending integer;occupied integer;sub text;
begin
 select * into c from public.organization_contracts where organization_id=p_org for update;
 if c.organization_id is null then raise exception 'NO_ACTIVE_CONTRACT';end if;
 if exists(select 1 from public.company_renewal_jobs where organization_id=p_org and state='syncing' and lease_until>now()) then raise exception 'RENEWAL_BUSY';end if;
 select count(*) into pending from public.company_departures d where d.organization_id=p_org and d.disposition='release_at_renewal' and d.state in ('scheduled','effective','attention') and d.effective_at<=c.valid_until
 and not exists(select 1 from public.company_reserved_seats r where r.departure_id=d.id and r.state in ('reserved','reassigned','applied'));
 occupied=public.company_seat_usage(p_org)-(select count(*) from public.company_reserved_seats where organization_id=p_org and state='release_pending');
 -- Scheduled-but-active members will vacate these seats before the boundary.
 occupied=occupied-(select count(*) from public.company_departures where organization_id=p_org and state in ('scheduled','attention') and effective_at<=c.valid_until and disposition='release_at_renewal');
 select stripe_subscription_id into sub from public.company_seat_orders where organization_id=p_org and status='active' order by updated_at desc limit 1;
 insert into public.company_renewal_jobs(organization_id,subscription_id,target_period_end,contracted_seats,desired_seats)
 values(p_org,sub,c.valid_until,c.seat_limit,greatest(least(5,c.seat_limit),c.seat_limit-pending,occupied))
 on conflict(organization_id) do update set subscription_id=excluded.subscription_id,target_period_end=excluded.target_period_end,contracted_seats=excluded.contracted_seats,
 desired_seats=excluded.desired_seats,revision=public.company_renewal_jobs.revision+1,state='pending',attempts=0,next_attempt_at=now(),last_error=null,lease=null,lease_until=null,updated_at=now();
end $$;
create function public.schedule_company_departure(p_org uuid,p_actor uuid,p_target uuid,p_successor uuid,p_effective timestamptz,p_zone text,p_disposition text,p_note text,p_request uuid,p_contract_version timestamptz)
returns uuid language plpgsql security invoker set search_path='' as $$
declare d public.company_departures;c public.organization_contracts;fp text;
begin
 perform 1 from public.organizations where id=p_org and active for update;if not found then raise exception 'FORBIDDEN';end if;
 if not public.company_can_offboard(p_org,p_actor,p_target) or p_actor=p_target then raise exception 'FORBIDDEN';end if;
 fp=md5(jsonb_build_array(p_target,p_successor,p_effective,p_zone,p_disposition,p_note)::text);
 select * into d from public.company_departures where organization_id=p_org and actor_id=p_actor and request_id=p_request;
 if d.id is not null then if d.fingerprint<>fp then raise exception 'IDEMPOTENCY_CONFLICT';end if;return d.id;end if;
 if p_request is null or p_effective<now()-interval '5 minutes' or p_effective>now()+interval '1 year' or p_disposition not in ('release_at_renewal','reserve') or not exists(select 1 from pg_timezone_names where name=p_zone) then raise exception 'INVALID_DEPARTURE';end if;
 if not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_target and active and role<>'owner') then raise exception 'OWNER_OR_INACTIVE';end if;
 if p_successor is null or p_successor=p_target or not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_successor and m.active and m.role<>'learner' and p.status='active') then raise exception 'SUCCESSOR_INVALID';end if;
 select * into c from public.organization_contracts where organization_id=p_org and active and valid_until>now() for update;
 if c.organization_id is null or c.updated_at is distinct from p_contract_version then raise exception 'CONTRACT_CHANGED';end if;
 insert into public.company_departures(organization_id,actor_id,target_id,successor_id,request_id,fingerprint,effective_at,time_zone,reason,note,disposition)
 values(p_org,p_actor,p_target,p_successor,p_request,fp,p_effective,p_zone,'VOLUNTARY_RESIGNATION',nullif(trim(p_note),''),p_disposition) returning * into d;
 perform public.refresh_company_renewal(p_org);
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_target,'departure_scheduled',jsonb_build_object('departure',d.id,'effective_at',p_effective,'disposition',p_disposition));return d.id;
end $$;
create function public.apply_company_departure(p_id uuid) returns void language plpgsql security invoker set search_path='' as $$
declare d public.company_departures;org uuid;
begin
 select organization_id into org from public.company_departures where id=p_id;perform 1 from public.organizations where id=org for update;
 select * into d from public.company_departures where id=p_id for update;
 if d.id is null or d.state not in ('scheduled','attention') or d.effective_at>now() then return;end if;
 if not public.company_can_offboard(d.organization_id,d.actor_id,d.target_id) then raise exception 'PERMISSION_REVOKED';end if;
 perform public.offboard_company_member(d.organization_id,d.actor_id,d.target_id,d.successor_id,'left_company');
 insert into public.company_reserved_seats(organization_id,departure_id,target_id,state) values(d.organization_id,d.id,d.target_id,case when d.disposition='reserve' then 'reserved' else 'release_pending' end);
 -- Commercial CRM belongs to the platform. Move only this organization's owned open accounts to the explicit successor.
 update public.crm_accounts set owner_id=d.successor_id,updated_at=now() where organization_id=d.organization_id and owner_id=d.target_id and stage not in ('won','lost');
 update public.company_departures set state='effective',processed_at=now(),version=version+1 where id=d.id;
 perform public.refresh_company_renewal(d.organization_id);
end $$;
create function public.cancel_company_departure(p_org uuid,p_actor uuid,p_id uuid,p_version integer) returns void language plpgsql security invoker set search_path='' as $$
declare d public.company_departures;
begin
 perform 1 from public.organizations where id=p_org for update;
 select * into d from public.company_departures where id=p_id and organization_id=p_org for update;
 if d.id is null or not public.company_can_offboard(p_org,p_actor,d.target_id) then raise exception 'FORBIDDEN';end if;
 if d.state='cancelled' then return;end if;
 if d.version<>p_version or d.state<>'scheduled' or d.effective_at<=now() then raise exception 'VERSION_OR_STATE_CONFLICT';end if;
 update public.company_departures set state='cancelled',version=version+1 where id=d.id;perform public.refresh_company_renewal(p_org);
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,d.target_id,'departure_cancelled',jsonb_build_object('departure',d.id));
end $$;
create function public.change_reserved_company_seat(p_org uuid,p_actor uuid,p_id uuid,p_version integer,p_action text,p_request uuid,p_email text default null,p_role text default 'learner',p_team uuid default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.company_reserved_seats;i uuid;
begin
 perform 1 from public.organizations where id=p_org for update;
 select * into r from public.company_reserved_seats where organization_id=p_org and id=p_id for update;
 if r.id is null or not public.company_can_offboard(p_org,p_actor,r.target_id) then raise exception 'FORBIDDEN';end if;
 if r.request_id=p_request then if r.request_action<>p_action or r.request_fingerprint is distinct from md5(jsonb_build_array(p_action,p_email,p_role,p_team)::text) then raise exception 'IDEMPOTENCY_CONFLICT';end if;return r.invitation_id;end if;
 if p_request is null or r.version<>p_version or r.state not in ('reserved','release_pending') then raise exception 'VERSION_OR_STATE_CONFLICT';end if;
 if exists(select 1 from public.company_renewal_jobs where organization_id=p_org and target_period_end<=now()+interval '5 minutes' and desired_seats<contracted_seats) then raise exception 'RENEWAL_LOCKED';end if;
 if p_action='reserve' then
  update public.company_reserved_seats set state='reserved' where id=r.id;update public.company_departures set disposition='reserve' where id=r.departure_id;
 elsif p_action='release' then
  update public.company_reserved_seats set state='release_pending' where id=r.id;update public.company_departures set disposition='release_at_renewal' where id=r.departure_id;
 elsif p_action='reassign' then
  update public.company_reserved_seats set state='reassigned' where id=r.id;
  i=public.create_company_invitation(p_org,p_actor,lower(trim(p_email)),p_role,null,p_team);
 else raise exception 'INVALID_ACTION';end if;
 update public.company_reserved_seats set version=version+1,request_id=p_request,request_action=p_action,request_fingerprint=md5(jsonb_build_array(p_action,p_email,p_role,p_team)::text),invitation_id=i,updated_at=now() where id=r.id;
 perform public.refresh_company_renewal(p_org);
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,r.target_id,'reserved_seat_changed',jsonb_build_object('reservation',r.id,'action',p_action,'invitation',i));return i;
end $$;
-- Service-only RPCs revalidate the actor inside the transaction; clients cannot forge an actor.
revoke all on function public.company_can_offboard(uuid,uuid,uuid),public.refresh_company_renewal(uuid),public.schedule_company_departure(uuid,uuid,uuid,uuid,timestamptz,text,text,text,uuid,timestamptz),public.apply_company_departure(uuid),public.cancel_company_departure(uuid,uuid,uuid,integer),public.change_reserved_company_seat(uuid,uuid,uuid,integer,text,uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.company_can_offboard(uuid,uuid,uuid),public.refresh_company_renewal(uuid),public.schedule_company_departure(uuid,uuid,uuid,uuid,timestamptz,text,text,text,uuid,timestamptz),public.apply_company_departure(uuid),public.cancel_company_departure(uuid,uuid,uuid,integer),public.change_reserved_company_seat(uuid,uuid,uuid,integer,text,uuid,text,text,uuid) to service_role;

create or replace function public.offboard_company_member(p_org uuid,p_actor uuid,p_target uuid,p_successor uuid,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare target public.organization_memberships; heir uuid;
begin
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'ORGANIZATION_UNAVAILABLE';end if;
 if not public.company_can_offboard(p_org,p_actor,p_target) then raise exception 'FORBIDDEN';end if;
 if p_actor=p_target then raise exception 'SELF';end if;
 if p_reason not in ('left_company','role_change','license_reassigned','other') then raise exception 'INVALID_REASON';end if;
 select * into target from public.organization_memberships where organization_id=p_org and user_id=p_target for update;
 if target.user_id is null or not target.active then raise exception 'INACTIVE';end if;
 if target.role='owner' then raise exception 'OWNER';end if;
 if p_successor is not null and (p_successor=p_target or not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_successor and active and role<>'learner')) then raise exception 'SUCCESSOR_INVALID';end if;
 heir=coalesce(p_successor,target.reports_to);
 update public.organization_memberships set reports_to=case when user_id=heir then target.reports_to else heir end
 where organization_id=p_org and reports_to=p_target;
 delete from public.organization_team_grants where organization_id=p_org and user_id=p_target;
 delete from public.organization_team_members where organization_id=p_org and user_id=p_target;
 update public.organization_memberships set active=false,can_brand=false,reports_to=null where organization_id=p_org and user_id=p_target;
 perform public.rebuild_organization_access(p_org);
 insert into public.company_seat_events(organization_id,actor_id,target_id,action,reason) values(p_org,p_actor,p_target,'offboarded',p_reason);
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_target,'member_offboarded',jsonb_build_object('reason',p_reason,'successor',heir));
end $$;

create function public.claim_company_renewal() returns setof public.company_renewal_jobs language plpgsql security invoker set search_path='' as $$
declare j public.company_renewal_jobs;
begin
 select * into j from public.company_renewal_jobs where (state='pending' and next_attempt_at<=now() or state='syncing' and lease_until<now()) and attempts<8 order by next_attempt_at for update skip locked limit 1;
 if j.organization_id is null then return;end if;
 update public.company_renewal_jobs set state='syncing',lease=gen_random_uuid(),lease_until=now()+interval '2 minutes',attempts=attempts+1 where organization_id=j.organization_id returning * into j;return next j;
end $$;
create function public.finish_company_renewal(p_org uuid,p_lease uuid,p_schedule text,p_error text) returns void language plpgsql security invoker set search_path='' as $$
begin
 update public.company_renewal_jobs set state=case when p_error is null then 'scheduled' when attempts>=8 or p_error in ('MANUAL_CONTRACT','EXISTING_SCHEDULE','BILLING_CONFIGURATION_CHANGED','RENEWAL_LOCKED') then 'attention' else 'pending' end,
 provider_schedule_id=coalesce(p_schedule,provider_schedule_id),last_error=case when p_error is null then null else left(p_error,80) end,lease=null,lease_until=null,next_attempt_at=now()+interval '1 hour',updated_at=now()
 where organization_id=p_org and lease=p_lease and state='syncing';
end $$;
-- Release only the number of seats actually confirmed by a paid cycle invoice, atomically with capacity synchronization.
create function public.sync_company_seat_renewal(p_order uuid,p_subscription text,p_customer text,p_plan text,p_seats integer,p_until timestamptz,p_active boolean,p_paid boolean,p_start timestamptz,p_invoice text,p_cycle boolean)
returns uuid language plpgsql security invoker set search_path='' as $$
declare org uuid;j public.company_renewal_jobs;released integer;
begin
 select organization_id into org from public.company_seat_orders where id=p_order;
 perform 1 from public.organizations where id=org for update;
 select * into j from public.company_renewal_jobs where organization_id=org for update;
 if j.organization_id is not null and j.subscription_id=p_subscription and j.state in ('scheduled','attention','pending') and p_start>=j.target_period_end and p_cycle and p_paid and p_active then
  if p_invoice is null or p_seats<>j.desired_seats then
   update public.company_renewal_jobs set state='attention',last_error='INVOICE_QUANTITY_MISMATCH',updated_at=now() where organization_id=org;
   return org;
  end if;
  released=greatest(0,j.contracted_seats-p_seats);
  update public.company_reserved_seats set state='applied',version=version+1,updated_at=now() where id in
   (select r.id from public.company_reserved_seats r join public.company_departures d on d.id=r.departure_id where r.organization_id=org and r.state='release_pending' and d.state='effective' and d.effective_at<=j.target_period_end order by r.created_at,r.id limit released);
  update public.company_renewal_jobs set state='reconciled',provider_invoice_id=p_invoice,last_error=null,updated_at=now() where organization_id=org;
 end if;
 return public.sync_company_seat_subscription(p_order,p_subscription,p_customer,p_plan,p_seats,p_until,p_active,p_paid);
end $$;
create function public.set_company_offboard_grant(p_org uuid,p_actor uuid,p_user uuid,p_team uuid,p_allow boolean) returns void language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in ('owner','admin') and p.status='active') then raise exception 'FORBIDDEN';end if;
 if not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_user and active and role in ('manager','supervisor')) then raise exception 'INVALID_LEADER';end if;
 insert into public.organization_team_grants(organization_id,team_id,user_id,can_offboard) values(p_org,p_team,p_user,p_allow) on conflict(organization_id,team_id,user_id) do update set can_offboard=excluded.can_offboard;
 insert into public.organization_audit_log(organization_id,actor_id,target_id,action,metadata) values(p_org,p_actor,p_user,'offboard_grant_changed',jsonb_build_object('team',p_team,'allowed',p_allow));
end $$;
revoke all on function public.claim_company_renewal(),public.finish_company_renewal(uuid,uuid,text,text),public.sync_company_seat_renewal(uuid,text,text,text,integer,timestamptz,boolean,boolean,timestamptz,text,boolean),public.set_company_offboard_grant(uuid,uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.claim_company_renewal(),public.finish_company_renewal(uuid,uuid,text,text),public.sync_company_seat_renewal(uuid,text,text,text,integer,timestamptz,boolean,boolean,timestamptz,text,boolean),public.set_company_offboard_grant(uuid,uuid,uuid,uuid,boolean) to service_role;

create or replace function public.company_can_invite(p_org uuid,p_actor uuid,p_team uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select (exists(select 1 from public.profiles p where p.id=p_actor and p.status='active' and p.role in ('owner','admin')) or
 exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and (m.role in ('owner','admin') or exists(select 1 from public.organization_team_grants g where g.organization_id=p_org and g.team_id=p_team and g.user_id=p_actor and g.can_invite)))) and not exists(select 1 from public.company_departures d where d.organization_id=p_org and d.target_id=p_actor and d.state in ('scheduled','attention','effective') and d.effective_at<=now())
$$;
-- Enforce the time cutoff on tenant data even before the asynchronous cleanup worker runs.
do $$declare r record;begin
 for r in select c.table_name from information_schema.columns c join pg_catalog.pg_class t on t.relname=c.table_name join pg_catalog.pg_namespace n on n.oid=t.relnamespace and n.nspname=c.table_schema where c.table_schema='public' and c.column_name='organization_id' and c.table_name not in ('profiles','user_preferences') and t.relkind in ('r','p') and t.relrowsecurity loop
  execute format('create policy scheduled_departure_cutoff on public.%I as restrictive for all to authenticated using(codezero_private.departure_access_allowed(organization_id)) with check(codezero_private.departure_access_allowed(organization_id))',r.table_name);
 end loop;
end$$;
create policy scheduled_departure_cutoff on public.organizations as restrictive for select to authenticated using(codezero_private.departure_access_allowed(id));
create policy company_brand_departure_cutoff on storage.objects as restrictive for select to authenticated using(bucket_id<>'company-brand' or case when split_part(name,'/',1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then codezero_private.departure_access_allowed(split_part(name,'/',1)::uuid) else false end);

create function public.refresh_advanced_company_renewals() returns integer language plpgsql security invoker set search_path='' as $$
declare r record;n integer=0;
begin
 for r in select j.organization_id from public.company_renewal_jobs j join public.organization_contracts c on c.organization_id=j.organization_id where j.state<>'syncing' and j.target_period_end<c.valid_until and exists(select 1 from public.company_departures d where d.organization_id=j.organization_id and d.state='scheduled') limit 50 loop
  perform public.refresh_company_renewal(r.organization_id);n=n+1;
 end loop;return n;
end $$;
revoke all on function public.refresh_advanced_company_renewals() from public,anon,authenticated;
grant execute on function public.refresh_advanced_company_renewals() to service_role;

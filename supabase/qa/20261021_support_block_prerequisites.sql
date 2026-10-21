-- QA ONLY: exact scoped prerequisites from existing main migrations. Production already has these.
create function codezero_private.is_platform_staff(p_actor uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.profiles where id=p_actor and status='active' and role in ('owner','admin'))
$$;
revoke all on function codezero_private.is_platform_staff(uuid) from public,anon,authenticated;
grant execute on function codezero_private.is_platform_staff(uuid) to service_role;

-- ───────────── CRM-01: prospects, contacts and closed sales ─────────────
create table public.crm_accounts (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(name) between 2 and 160),
 source text not null check(source in ('web','referral','event','outbound','linkedin','other')),
 stage text not null default 'lead' check(stage in ('lead','contacted','demo','proposal','won','lost')),
 organization_id uuid references public.organizations(id) on delete set null,
 expected_seats integer check(expected_seats between 1 and 100000),
 expected_mxn_cents bigint check(expected_mxn_cents between 0 and 100000000000),
 next_step text check(length(next_step)<=300), next_step_at timestamptz,
 lost_reason text check(lost_reason in ('price','timing','no_budget','competitor','no_response','not_fit','other')),
 owner_id uuid not null references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), closed_at timestamptz,
 check((stage in ('won','lost'))=(closed_at is not null)),
 check((stage='lost')=(lost_reason is not null))
);
create index crm_accounts_stage_idx on public.crm_accounts(stage,updated_at desc);
create index crm_accounts_owner_idx on public.crm_accounts(owner_id);
create index crm_accounts_organization_idx on public.crm_accounts(organization_id) where organization_id is not null;
create table public.crm_contacts (
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references public.crm_accounts(id) on delete cascade,
 full_name text check(length(full_name) between 1 and 120),
 email text check(email=lower(email) and length(email)<=200),
 phone text check(phone ~ '^[+]?[0-9]{7,15}$'),
 created_at timestamptz not null default now(),
 check(coalesce(full_name,email,phone) is not null)
);
create index crm_contacts_account_idx on public.crm_contacts(account_id);
create table public.crm_activities (
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references public.crm_accounts(id) on delete cascade,
 actor_id uuid references auth.users(id),
 kind text not null check(kind in ('created','note','stage_change','alert')),
 body text check(length(body)<=2000), metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index crm_activities_account_idx on public.crm_activities(account_id,created_at desc);
create index crm_activities_actor_idx on public.crm_activities(actor_id);

create function public.crm_create_account(p_actor uuid,p_name text,p_source text,p_contact_name text,p_contact_email text,p_contact_phone text,p_seats integer,p_cents bigint,p_next_step text,p_next_at timestamptz)
returns uuid language plpgsql security invoker set search_path='' as $$
declare account uuid;
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN';end if;
 insert into public.crm_accounts(name,source,expected_seats,expected_mxn_cents,next_step,next_step_at,owner_id)
 values(trim(p_name),p_source,p_seats,p_cents,nullif(trim(p_next_step),''),p_next_at,p_actor) returning id into account;
 if coalesce(p_contact_name,p_contact_email,p_contact_phone) is not null then
  insert into public.crm_contacts(account_id,full_name,email,phone) values(account,nullif(trim(p_contact_name),''),lower(nullif(trim(p_contact_email),'')),nullif(p_contact_phone,''));
 end if;
 insert into public.crm_activities(account_id,actor_id,kind) values(account,p_actor,'created');
 return account;
end $$;

-- Mirrors lib/crm.ts crmCanMove. Closed deals never reopen by editing: lost→lead only.
create function public.crm_move_stage(p_actor uuid,p_account uuid,p_stage text,p_lost_reason text,p_organization uuid,p_note text)
returns void language plpgsql security invoker set search_path='' as $$
declare current_stage text;
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN';end if;
 select stage into current_stage from public.crm_accounts where id=p_account for update;
 if current_stage is null then raise exception 'UNKNOWN_ACCOUNT';end if;
 if not (current_stage,p_stage) in (('lead','contacted'),('lead','lost'),('contacted','demo'),('contacted','proposal'),('contacted','lost'),('demo','proposal'),('demo','lost'),('proposal','won'),('proposal','lost'),('proposal','demo'),('lost','lead')) then raise exception 'INVALID_TRANSITION';end if;
 if p_organization is not null and (p_stage<>'won' or not exists(select 1 from public.organizations where id=p_organization)) then raise exception 'INVALID_ORGANIZATION';end if;
 update public.crm_accounts set stage=p_stage,updated_at=now(),
  closed_at=case when p_stage in ('won','lost') then now() end,
  lost_reason=case when p_stage='lost' then p_lost_reason end,
  organization_id=coalesce(p_organization,organization_id)
 where id=p_account;
 insert into public.crm_activities(account_id,actor_id,kind,body,metadata) values(p_account,p_actor,'stage_change',nullif(trim(p_note),''),jsonb_build_object('from',current_stage,'to',p_stage,'lost_reason',p_lost_reason));
end $$;

create function public.crm_add_note(p_actor uuid,p_account uuid,p_body text,p_next_step text,p_next_at timestamptz)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN';end if;
 if length(trim(coalesce(p_body,'')))=0 and p_next_step is null then raise exception 'EMPTY_NOTE';end if;
 update public.crm_accounts set updated_at=now(),next_step=coalesce(nullif(trim(p_next_step),''),next_step),next_step_at=coalesce(p_next_at,next_step_at) where id=p_account and stage not in ('won','lost');
 if not found then raise exception 'ACCOUNT_CLOSED';end if;
 if length(trim(coalesce(p_body,'')))>0 then insert into public.crm_activities(account_id,actor_id,kind,body) values(p_account,p_actor,'note',trim(p_body));end if;
end $$;

-- ───────────── ENT-IMPORT-01: bulk invitations from Excel/CSV ─────────────
alter table public.organization_invitations
 add column job_title text check(job_title is null or length(job_title)<=120),
 add column invited_name text check(invited_name is null or length(invited_name)<=120),
 add column import_batch_id uuid;
create table public.company_import_batches (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 actor_id uuid not null references auth.users(id),
 file_name text check(length(file_name)<=200),
 row_count integer not null check(row_count between 1 and 500),
 created_at timestamptz not null default now()
);
create index company_import_batches_org_idx on public.company_import_batches(organization_id,created_at desc);
create index company_import_batches_actor_idx on public.company_import_batches(actor_id);
alter table public.organization_invitations add constraint invitation_import_batch_fk foreign key(import_batch_id) references public.company_import_batches(id) on delete set null;
create index organization_invitations_import_idx on public.organization_invitations(import_batch_id) where import_batch_id is not null;

-- All-or-nothing: one invalid row, missing capacity or permission rolls back the whole file.
create function public.import_company_invitations(p_org uuid,p_actor uuid,p_file text,p_rows jsonb)
returns table(email text,invitation uuid) language plpgsql security invoker set search_path='' as $$
declare item jsonb; batch uuid; team uuid; manager uuid; invite uuid; total integer;
begin
 if jsonb_typeof(p_rows)<>'array' then raise exception 'INVALID_IMPORT';end if;
 total=jsonb_array_length(p_rows);
 if total not between 1 and 500 then raise exception 'INVALID_IMPORT';end if;
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and m.role in ('owner','admin')) and not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN';end if;
 insert into public.company_import_batches(organization_id,actor_id,file_name,row_count) values(p_org,p_actor,left(p_file,200),total) returning id into batch;
 for item in select value from jsonb_array_elements(p_rows) loop
  team=null;manager=null;
  if nullif(item->>'team','') is not null then
   select id into team from public.organization_teams where organization_id=p_org and name=item->>'team';
   if team is null then raise exception 'UNKNOWN_TEAM';end if;
  end if;
  if nullif(item->>'reports_to_email','') is not null then
   select m.user_id into manager from public.organization_memberships m where m.organization_id=p_org and m.active and m.role<>'learner' and codezero_private.company_verified_email(m.user_id)=lower(item->>'reports_to_email');
   if manager is null then raise exception 'INVALID_MANAGER';end if;
  end if;
  invite=public.create_company_invitation(p_org,p_actor,lower(trim(item->>'email')),item->>'role',manager,team);
  update public.organization_invitations set job_title=nullif(trim(item->>'job_title'),''),invited_name=nullif(trim(item->>'display_name'),''),import_batch_id=batch where id=invite;
  email=lower(trim(item->>'email'));invitation=invite;return next;
 end loop;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'invitations_imported',jsonb_build_object('batch',batch,'rows',total));
end $$;

-- The imported job title lands on the membership once the person accepts.
create function codezero_private.apply_invitation_job_title() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.accepted_user_id is not null and old.accepted_user_id is null and new.job_title is not null then
  update public.organization_memberships set job_title=new.job_title where organization_id=new.organization_id and user_id=new.accepted_user_id and job_title is null;
 end if;
 return new;
end $$;
create trigger organization_invitation_job_title after update of accepted_user_id on public.organization_invitations for each row execute function codezero_private.apply_invitation_job_title();

-- ───────────── BILL-SEAT-01 · LIC-02 · OFF-01: licenses and safe offboarding ─────────────
create table public.company_seat_events (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 actor_id uuid not null references auth.users(id),
 target_id uuid references auth.users(id),
 action text not null check(action in ('offboarded','reassigned')),
 reason text not null check(reason in ('left_company','role_change','license_reassigned','other')),
 invitation_id uuid references public.organization_invitations(id) on delete set null,
 created_at timestamptz not null default now()
);
create index company_seat_events_org_idx on public.company_seat_events(organization_id,created_at desc);
create index company_seat_events_actor_idx on public.company_seat_events(actor_id);
create index company_seat_events_target_idx on public.company_seat_events(target_id);
create index company_seat_events_invitation_idx on public.company_seat_events(invitation_id) where invitation_id is not null;

-- Learning evidence, certificates and audit history are kept; only access is removed.
create function public.offboard_company_member(p_org uuid,p_actor uuid,p_target uuid,p_successor uuid,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare target public.organization_memberships; heir uuid;
begin
 perform 1 from public.organizations where id=p_org and active for update;
 if not found then raise exception 'ORGANIZATION_UNAVAILABLE';end if;
 if not exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and m.role in ('owner','admin')) then raise exception 'FORBIDDEN';end if;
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

-- LIC-02: the freed seat is handed to a new invitation in the same transaction.
create function public.reassign_company_seat(p_org uuid,p_actor uuid,p_target uuid,p_email text,p_role text,p_team uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare invite uuid;
begin
 perform public.offboard_company_member(p_org,p_actor,p_target,null,'license_reassigned');
 invite=public.create_company_invitation(p_org,p_actor,p_email,p_role,null,p_team);
 insert into public.company_seat_events(organization_id,actor_id,target_id,action,reason,invitation_id) values(p_org,p_actor,p_target,'reassigned','license_reassigned',invite);
 return invite;
end $$;


alter table public.crm_accounts enable row level security;revoke all on public.crm_accounts from public,anon,authenticated;grant all on public.crm_accounts to service_role;
alter table public.crm_contacts enable row level security;revoke all on public.crm_contacts from public,anon,authenticated;grant all on public.crm_contacts to service_role;
alter table public.crm_activities enable row level security;revoke all on public.crm_activities from public,anon,authenticated;grant all on public.crm_activities to service_role;
alter table public.company_import_batches enable row level security;revoke all on public.company_import_batches from public,anon,authenticated;grant all on public.company_import_batches to service_role;
alter table public.company_seat_events enable row level security;revoke all on public.company_seat_events from public,anon,authenticated;grant all on public.company_seat_events to service_role;
revoke all on function public.crm_create_account(uuid,text,text,text,text,text,integer,bigint,text,timestamptz),public.crm_move_stage(uuid,uuid,text,text,uuid,text),public.crm_add_note(uuid,uuid,text,text,timestamptz),public.import_company_invitations(uuid,uuid,text,jsonb),public.offboard_company_member(uuid,uuid,uuid,uuid,text),public.reassign_company_seat(uuid,uuid,uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.crm_create_account(uuid,text,text,text,text,text,integer,bigint,text,timestamptz),public.crm_move_stage(uuid,uuid,text,text,uuid,text),public.crm_add_note(uuid,uuid,text,text,timestamptz),public.import_company_invitations(uuid,uuid,text,jsonb),public.offboard_company_member(uuid,uuid,uuid,uuid,text),public.reassign_company_seat(uuid,uuid,uuid,text,text,uuid) to service_role;
revoke all on function codezero_private.apply_invitation_job_title() from public,anon,authenticated;
create table public.company_seat_orders (
 id uuid primary key default gen_random_uuid(),
 requester_id uuid not null references public.profiles(id),
 organization_id uuid unique references public.organizations(id),
 company_name text not null check(length(company_name) between 2 and 120),
 plan_name text not null check(plan_name in ('starter','pro')),
 requested_seats integer not null check(requested_seats between 5 and 100000),
 stripe_subscription_id text unique,
 stripe_customer_id text,
 status text not null default 'pending' check(status in ('pending','active','inactive')),
 permissions_acknowledged_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.company_seat_orders enable row level security;
revoke all on public.company_seat_orders from public,anon,authenticated;
grant select on public.company_seat_orders to authenticated;
grant all on public.company_seat_orders to service_role;
create policy seat_orders_own on public.company_seat_orders for select to authenticated using(requester_id=(select auth.uid()));
create index company_seat_orders_requester on public.company_seat_orders(requester_id);
create function public.sync_company_seat_subscription(p_order uuid,p_subscription text,p_customer text,p_plan text,p_seats integer,p_until timestamptz,p_active boolean,p_paid boolean) returns uuid language plpgsql set search_path='' as $$
declare order_row public.company_seat_orders;org uuid;person public.profiles;
begin
 select * into order_row from public.company_seat_orders where id=p_order for update;
 if order_row.id is null or order_row.stripe_customer_id is not null and order_row.stripe_customer_id<>p_customer or order_row.stripe_subscription_id is not null and order_row.stripe_subscription_id<>p_subscription then raise exception 'INVALID_ORDER';end if;
 if p_plan is null or p_seats is null or p_until is null or p_active is null or p_paid is null or p_plan not in ('starter','pro') or p_seats<5 or p_seats>100000 or p_subscription is null or p_customer is null then raise exception 'INVALID_SEATS';end if;
 select * into person from public.profiles where id=order_row.requester_id;
 if person.id is null or person.role='owner' or person.status<>'active' or codezero_private.company_verified_email(person.id) is null then raise exception 'INVALID_RESPONSIBLE';end if;
 org=order_row.organization_id;
 if org is null then
  if not p_active or not p_paid or p_until<=now() or p_plan<>order_row.plan_name or p_seats<>order_row.requested_seats then return null;end if;
  insert into public.organizations(name) values(order_row.company_name) returning id into org;
  insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
  values(org,p_subscription,p_seats,p_plan,p_until,true,person.id);
  insert into public.organization_memberships(organization_id,user_id,display_name,role) values(org,person.id,coalesce(nullif(person.full_name,''),'Responsable'),'owner');
  perform public.rebuild_organization_access(org);
 end if;
 perform 1 from public.organizations where id=org for update;
 if p_active and public.company_seat_usage(org)>p_seats then raise exception 'SEATS_BELOW_USAGE';end if;
 insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
 values(org,p_subscription,p_seats,p_plan,p_until,p_active and p_paid,person.id)
 on conflict(organization_id) do update set seat_limit=excluded.seat_limit,plan_name=excluded.plan_name,
 valid_until=case when excluded.active then excluded.valid_until else public.organization_contracts.valid_until end,
 active=excluded.active,updated_at=now();
 update public.company_seat_orders set organization_id=org,stripe_subscription_id=p_subscription,stripe_customer_id=p_customer,status=case when p_active and p_paid then 'active' else 'inactive' end,updated_at=now() where id=p_order;
 return org;
end $$;
revoke all on function public.sync_company_seat_subscription(uuid,text,text,text,integer,timestamptz,boolean,boolean) from public,anon,authenticated;
grant execute on function public.sync_company_seat_subscription(uuid,text,text,text,integer,timestamptz,boolean,boolean) to service_role;

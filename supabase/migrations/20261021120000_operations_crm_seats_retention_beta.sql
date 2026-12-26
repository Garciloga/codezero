-- Operations release (additive). CRM-01 · ENT-IMPORT-01 · BILL-SEAT-01/LIC-02/OFF-01 ·
-- RET-05/LIF-01 · closed beta. Tables are server-only (RLS on, no client grants);
-- every mutation goes through a SECURITY INVOKER RPC executable only by service_role.
begin;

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

-- ───────────── RET-05 · LIF-01: retention alerts and data lifecycle ─────────────
create table public.retention_alerts (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('renewal_due','contract_expired','low_seat_usage','team_inactive','learner_inactive','deal_stalled')),
 severity text not null check(severity in ('info','warning','critical')),
 organization_id uuid references public.organizations(id) on delete cascade,
 user_id uuid references auth.users(id) on delete cascade,
 crm_account_id uuid references public.crm_accounts(id) on delete cascade,
 dedupe_key text not null unique check(length(dedupe_key)<=200),
 detail jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 resolved_at timestamptz, resolved_by uuid references auth.users(id),
 check(num_nonnulls(organization_id,user_id,crm_account_id)=1),
 check((resolved_at is null)=(resolved_by is null))
);
create index retention_alerts_open_idx on public.retention_alerts(created_at desc) where resolved_at is null;
create index retention_alerts_org_idx on public.retention_alerts(organization_id) where organization_id is not null;
create index retention_alerts_user_idx on public.retention_alerts(user_id) where user_id is not null;
create index retention_alerts_account_idx on public.retention_alerts(crm_account_id) where crm_account_id is not null;
create index retention_alerts_resolver_idx on public.retention_alerts(resolved_by) where resolved_by is not null;

-- Aggregated inputs only: contract, seat usage and last first-party activity date.
create function public.retention_org_signals() returns table(organization_id uuid,name text,seat_limit integer,used integer,active boolean,valid_until timestamptz,members jsonb)
language sql stable security invoker set search_path='' as $$
 select o.id,o.name,c.seat_limit,public.company_seat_usage(o.id),c.active,c.valid_until,
  coalesce((select jsonb_agg(jsonb_build_object('user_id',m.user_id,'last_seen',(select max(u.last_seen) from public.platform_usage_daily u where u.user_id=m.user_id))) from public.organization_memberships m where m.organization_id=o.id and m.active),'[]'::jsonb)
 from public.organizations o join public.organization_contracts c on c.organization_id=o.id where o.active
$$;
create function public.retention_learner_signals() returns table(user_id uuid,plan_name text,last_seen timestamptz,created_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select p.id,p.plan_name,(select max(u.last_seen) from public.platform_usage_daily u where u.user_id=p.id),p.created_at
 from public.profiles p where p.status='active' and p.deleted_at is null and p.role='user' and p.plan_name<>'free'
$$;
create function public.record_retention_alerts(p_alerts jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare inserted integer;
begin
 if jsonb_typeof(p_alerts)<>'array' or jsonb_array_length(p_alerts)>5000 then raise exception 'INVALID_ALERTS';end if;
 insert into public.retention_alerts(kind,severity,organization_id,user_id,crm_account_id,dedupe_key,detail)
 select a->>'kind',a->>'severity',(a->>'organization_id')::uuid,(a->>'user_id')::uuid,(a->>'crm_account_id')::uuid,a->>'dedupe_key',coalesce(a->'detail','{}'::jsonb)
 from jsonb_array_elements(p_alerts) a
 on conflict(dedupe_key) do nothing;
 get diagnostics inserted=row_count;
 return inserted;
end $$;
create function public.resolve_retention_alert(p_actor uuid,p_alert uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN';end if;
 update public.retention_alerts set resolved_at=now(),resolved_by=p_actor where id=p_alert and resolved_at is null;
 if not found then raise exception 'UNKNOWN_ALERT';end if;
end $$;

-- ───────────── Closed beta (10–20 learners, target 2 Nov 2026) ─────────────
create table public.beta_participants (
 user_id uuid primary key references auth.users(id) on delete cascade,
 cohort text not null default 'beta-2026-11' check(cohort='beta-2026-11'),
 status text not null default 'invited' check(status in ('invited','active','completed','withdrawn')),
 invited_by uuid not null references auth.users(id),
 invited_at timestamptz not null default now(), consent_at timestamptz,
 notes text check(length(notes)<=500),
 check(status<>'active' or consent_at is not null)
);
create index beta_participants_inviter_idx on public.beta_participants(invited_by);
create table public.beta_feedback (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.beta_participants(user_id) on delete cascade,
 area text not null check(area in ('learning','practice','assessment','mobile','billing','other')),
 rating smallint not null check(rating between 1 and 5),
 message text not null check(length(message) between 5 and 2000),
 created_at timestamptz not null default now()
);
create index beta_feedback_user_idx on public.beta_feedback(user_id,created_at desc);

create function public.beta_invite(p_actor uuid,p_email text) returns uuid language plpgsql security invoker set search_path='' as $$
declare learner uuid;
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended('beta-2026-11',0));
 select id into learner from public.profiles where lower(email)=lower(trim(p_email)) and status='active' and role='user';
 if learner is null then raise exception 'UNKNOWN_LEARNER';end if;
 if exists(select 1 from public.beta_participants where user_id=learner and status in ('invited','active','completed')) then return learner;end if;
 if (select count(*) from public.beta_participants where status in ('invited','active','completed'))>=20 then raise exception 'BETA_FULL';end if;
 insert into public.beta_participants(user_id,invited_by) values(learner,p_actor)
 on conflict(user_id) do update set status='invited',invited_by=excluded.invited_by,invited_at=now(),consent_at=null;
 return learner;
end $$;
create function public.beta_set_status(p_actor uuid,p_user uuid,p_status text) returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_actor=p_user then
  -- A participant may only consent (invited→active) or withdraw themselves.
  if p_status='active' then update public.beta_participants set status='active',consent_at=now() where user_id=p_user and status='invited';
  elsif p_status='withdrawn' then update public.beta_participants set status='withdrawn' where user_id=p_user and status in ('invited','active');
  else raise exception 'FORBIDDEN';end if;
 elsif codezero_private.is_platform_staff(p_actor) and p_status in ('completed','withdrawn') then
  update public.beta_participants set status=p_status where user_id=p_user and status in ('invited','active');
 else raise exception 'FORBIDDEN';end if;
 if not found then raise exception 'INVALID_TRANSITION';end if;
end $$;
create function public.beta_submit_feedback(p_user uuid,p_area text,p_rating integer,p_message text) returns uuid language plpgsql security invoker set search_path='' as $$
declare feedback uuid;
begin
 if not exists(select 1 from public.beta_participants where user_id=p_user and status='active') then raise exception 'FORBIDDEN';end if;
 if (select count(*) from public.beta_feedback where user_id=p_user and created_at>now()-interval '1 day')>=10 then raise exception 'RATE_LIMITED';end if;
 insert into public.beta_feedback(user_id,area,rating,message) values(p_user,p_area,p_rating,trim(p_message)) returning id into feedback;
 return feedback;
end $$;

-- LIF-01: operational records only; windows mirror lib/data-lifecycle.ts.
create function public.purge_operational_data() returns jsonb language plpgsql security invoker set search_path='' as $$
declare a integer; b integer; c integer; d integer;
begin
 delete from public.retention_alerts where resolved_at<now()-interval '180 days';get diagnostics a=row_count;
 delete from public.company_import_batches where created_at<now()-interval '365 days';get diagnostics b=row_count;
 delete from public.crm_activities x using public.crm_accounts y where y.id=x.account_id and y.stage='lost' and y.updated_at<now()-interval '730 days' and x.kind<>'stage_change';get diagnostics c=row_count;
 delete from public.beta_feedback where created_at<now()-interval '365 days';get diagnostics d=row_count;
 return jsonb_build_object('retention_alerts',a,'company_import_batches',b,'crm_activities',c,'beta_feedback',d);
end $$;

-- Server-only tables.
alter table public.crm_accounts enable row level security;
alter table public.crm_contacts enable row level security;
alter table public.crm_activities enable row level security;
alter table public.company_import_batches enable row level security;
alter table public.company_seat_events enable row level security;
alter table public.retention_alerts enable row level security;
alter table public.beta_participants enable row level security;
alter table public.beta_feedback enable row level security;
revoke all on public.crm_accounts,public.crm_contacts,public.crm_activities,public.company_import_batches,public.company_seat_events,public.retention_alerts,public.beta_participants,public.beta_feedback from public,anon,authenticated;
grant select,insert,update,delete on public.crm_accounts,public.crm_contacts,public.crm_activities,public.company_import_batches,public.company_seat_events,public.retention_alerts,public.beta_participants,public.beta_feedback to service_role;

revoke all on function public.crm_create_account(uuid,text,text,text,text,text,integer,bigint,text,timestamptz),public.crm_move_stage(uuid,uuid,text,text,uuid,text),public.crm_add_note(uuid,uuid,text,text,timestamptz),
 public.import_company_invitations(uuid,uuid,text,jsonb),public.offboard_company_member(uuid,uuid,uuid,uuid,text),public.reassign_company_seat(uuid,uuid,uuid,text,text,uuid),
 public.retention_org_signals(),public.retention_learner_signals(),public.record_retention_alerts(jsonb),public.resolve_retention_alert(uuid,uuid),
 public.beta_invite(uuid,text),public.beta_set_status(uuid,uuid,text),public.beta_submit_feedback(uuid,text,integer,text),public.purge_operational_data(),
 codezero_private.apply_invitation_job_title() from public,anon,authenticated;
grant execute on function public.crm_create_account(uuid,text,text,text,text,text,integer,bigint,text,timestamptz),public.crm_move_stage(uuid,uuid,text,text,uuid,text),public.crm_add_note(uuid,uuid,text,text,timestamptz),
 public.import_company_invitations(uuid,uuid,text,jsonb),public.offboard_company_member(uuid,uuid,uuid,uuid,text),public.reassign_company_seat(uuid,uuid,uuid,text,text,uuid),
 public.retention_org_signals(),public.retention_learner_signals(),public.record_retention_alerts(jsonb),public.resolve_retention_alert(uuid,uuid),
 public.beta_invite(uuid,text),public.beta_set_status(uuid,uuid,text),public.beta_submit_feedback(uuid,text,integer,text),public.purge_operational_data() to service_role;
commit;

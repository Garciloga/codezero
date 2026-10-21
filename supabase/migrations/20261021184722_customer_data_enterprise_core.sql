-- Additive customer core. No direct browser grants; server checks actor and scope again.
create table public.client_core_audit (
 id bigint generated always as identity primary key,
 organization_id uuid not null references public.organizations(id),
 actor_id uuid not null references auth.users(id), action text not null,
 target_id uuid, metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index client_core_audit_org_idx on public.client_core_audit(organization_id,created_at desc);
create index client_core_audit_actor_idx on public.client_core_audit(actor_id);
create table public.client_data_requests (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
 requested_by uuid not null references auth.users(id),
 kind text not null check(kind in ('export','rectification','restriction','erasure','transfer')),
 status text not null default 'requested' check(status in ('requested','in_review','fulfilled','rejected')),
 detail text not null check(length(detail) between 10 and 2000),
 resolution text check(length(resolution) between 10 and 2000),
 reviewed_by uuid references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check((status in ('fulfilled','rejected'))=(resolution is not null))
);
create index client_data_requests_org_idx on public.client_data_requests(organization_id,created_at desc);
create index client_data_requests_actor_idx on public.client_data_requests(requested_by);
create index client_data_requests_reviewer_idx on public.client_data_requests(reviewed_by);
create table public.company_continuity_processes (
 id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations(id),
 title text not null check(length(title) between 3 and 160), area text not null check(area in ('onboarding','support','operations')),
 procedure text not null check(length(procedure) between 20 and 8000),
 competencies text not null check(length(competencies) between 1 and 1000),
 decisions jsonb not null check(jsonb_typeof(decisions)='array' and jsonb_array_length(decisions) between 1 and 12),
 rubric text not null check(length(rubric) between 10 and 2000),
 owner_id uuid not null references auth.users(id),backup_id uuid not null references auth.users(id),
 version integer not null default 1,reviewed_by uuid references auth.users(id),reviewed_at timestamptz,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),check(owner_id<>backup_id),
 unique(organization_id,title)
);
create index company_continuity_org_idx on public.company_continuity_processes(organization_id,updated_at desc);
create index company_continuity_owner_idx on public.company_continuity_processes(owner_id);
create index company_continuity_backup_idx on public.company_continuity_processes(backup_id);
create index company_continuity_reviewer_idx on public.company_continuity_processes(reviewed_by);
alter table public.client_core_audit enable row level security;
alter table public.client_data_requests enable row level security;
alter table public.company_continuity_processes enable row level security;
revoke all on public.client_core_audit,public.client_data_requests,public.company_continuity_processes from public,anon,authenticated;
grant select,insert,update,delete on public.client_core_audit,public.client_data_requests,public.company_continuity_processes to service_role;
grant usage,select on sequence public.client_core_audit_id_seq to service_role;

create function codezero_private.client_core_allowed(p_actor uuid,p_org uuid) returns boolean
 language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=p_actor and p.status='active' and p.deleted_at is null)
 and (exists(select 1 from public.profiles p where p.id=p_actor and p.role in ('owner','admin'))
 or exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
 where m.organization_id=p_org and m.user_id=p_actor and m.active and o.active and m.role in ('owner','admin')))
$$;
revoke all on function codezero_private.client_core_allowed(uuid,uuid) from public,anon,authenticated;
grant execute on function codezero_private.client_core_allowed(uuid,uuid) to service_role;

create function public.client_core_list(p_actor uuid,p_search text default '',p_page integer default 1) returns jsonb
 language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN';end if;
 if p_page not between 1 and 100000 or length(p_search)>120 then raise exception 'INVALID_INPUT';end if;
 select jsonb_build_object('total',count(*),'rows',coalesce((select jsonb_agg(to_jsonb(x)) from (
 select o.id,o.name,o.active,c.plan_name,c.seat_limit as seats,c.active as contract_active,c.valid_until,
 (select count(*) from public.organization_memberships m where m.organization_id=o.id and m.active) as members,
 (select count(*) from public.organization_teams t where t.organization_id=o.id) as teams,
 public.company_seat_usage(o.id) as used,
 (select count(*) from public.retention_alerts a where a.organization_id=o.id and a.resolved_at is null) as alerts,
 (select max(u.last_seen) from public.platform_usage_daily u join public.organization_memberships m on m.user_id=u.user_id where m.organization_id=o.id and m.active) as last_seen
 from public.organizations o left join public.organization_contracts c on c.organization_id=o.id
 where position(lower(trim(p_search)) in lower(o.name))>0 order by lower(o.name),o.id limit 25 offset (p_page-1)*25
 ) x),'[]'::jsonb)) into result from public.organizations o where position(lower(trim(p_search)) in lower(o.name))>0;
 return result;
end $$;

create function public.client_core_detail(p_actor uuid,p_org uuid,p_export boolean default false) returns jsonb
 language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if not codezero_private.client_core_allowed(p_actor,p_org) then raise exception 'FORBIDDEN';end if;
 if not exists(select 1 from public.organizations where id=p_org) then raise exception 'NOT_FOUND';end if;
 select jsonb_build_object('organization',jsonb_build_object('id',o.id,'name',o.name,'active',o.active),
 'contract',(select jsonb_build_object('plan',c.plan_name,'seats',c.seat_limit,'active',c.active,'valid_until',c.valid_until) from public.organization_contracts c where c.organization_id=p_org),
 'members',coalesce((select jsonb_agg(jsonb_build_object('user_id',m.user_id,'name',m.display_name,'role',m.role,'active',m.active,'job_title',m.job_title,'reports_to',m.reports_to)) from public.organization_memberships m where m.organization_id=p_org),'[]'::jsonb),
 'teams',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name)) from public.organization_teams t where t.organization_id=p_org),'[]'::jsonb),
 'processes',coalesce((select jsonb_agg(to_jsonb(p)) from public.company_continuity_processes p where p.organization_id=p_org),'[]'::jsonb),
 'requests',coalesce((select jsonb_agg(to_jsonb(r)) from (select * from public.client_data_requests where organization_id=p_org order by created_at desc limit 100) r),'[]'::jsonb),
 'audit',coalesce((select jsonb_agg(to_jsonb(a)) from (select action,target_id,created_at from public.client_core_audit where organization_id=p_org order by created_at desc limit 50) a),'[]'::jsonb)
 ) into result from public.organizations o where o.id=p_org;
 insert into public.client_core_audit(organization_id,actor_id,action) values(p_org,p_actor,case when p_export then 'export' else 'view' end);
 return result;
end $$;

create function public.client_core_request(p_actor uuid,p_org uuid,p_kind text,p_detail text) returns uuid
 language plpgsql security invoker set search_path='' as $$
declare request_id uuid;
begin
 if not codezero_private.client_core_allowed(p_actor,p_org) then raise exception 'FORBIDDEN';end if;
 insert into public.client_data_requests(organization_id,requested_by,kind,detail) values(p_org,p_actor,p_kind,trim(p_detail)) returning id into request_id;
 insert into public.client_core_audit(organization_id,actor_id,action,target_id,metadata) values(p_org,p_actor,'request_created',request_id,jsonb_build_object('kind',p_kind));
 return request_id;
end $$;
create function public.client_core_resolve(p_actor uuid,p_org uuid,p_request uuid,p_status text,p_resolution text) returns void
 language plpgsql security invoker set search_path='' as $$
declare current_state text;
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN';end if;
 select status into current_state from public.client_data_requests where id=p_request and organization_id=p_org for update;
 if current_state is null then raise exception 'NOT_FOUND';end if;
 if not (current_state,p_status) in (('requested','in_review'),('in_review','fulfilled'),('in_review','rejected')) then raise exception 'INVALID_TRANSITION';end if;
 update public.client_data_requests set status=p_status,resolution=case when p_status in ('fulfilled','rejected') then trim(p_resolution) end,reviewed_by=p_actor,updated_at=now() where id=p_request;
 if p_status in ('fulfilled','rejected') and length(coalesce(trim(p_resolution),''))<10 then raise exception 'EVIDENCE_REQUIRED';end if;
 insert into public.client_core_audit(organization_id,actor_id,action,target_id,metadata) values(p_org,p_actor,'request_'||p_status,p_request,jsonb_build_object('previous',current_state));
end $$;
create function public.client_core_organization(p_actor uuid,p_org uuid,p_name text,p_active boolean,p_reason text) returns void
 language plpgsql security invoker set search_path='' as $$
declare old_active boolean;
begin
 if not codezero_private.is_platform_staff(p_actor) then raise exception 'FORBIDDEN';end if;
 if length(trim(p_name)) not between 2 and 120 or length(trim(p_reason)) not between 10 and 500 then raise exception 'INVALID_INPUT';end if;
 select active into old_active from public.organizations where id=p_org for update;
 if old_active is null then raise exception 'NOT_FOUND';end if;
 update public.organizations set name=trim(p_name),active=p_active where id=p_org;
 insert into public.client_core_audit(organization_id,actor_id,action,metadata) values(p_org,p_actor,'organization_updated',jsonb_build_object('from_active',old_active,'to_active',p_active,'reason',trim(p_reason)));
end $$;

create function public.client_core_process(p_actor uuid,p_org uuid,p_id uuid,p_version integer,p_data jsonb) returns uuid
 language plpgsql security invoker set search_path='' as $$
declare result_id uuid; own uuid; backup uuid;
begin
 if not codezero_private.client_core_allowed(p_actor,p_org) then raise exception 'FORBIDDEN';end if;
 own:=(p_data->>'owner')::uuid;backup:=(p_data->>'backup')::uuid;
 if (select count(*) from public.organization_memberships where organization_id=p_org and active and user_id in (own,backup))<>2 then raise exception 'INVALID_TEAM_MEMBERS';end if;
 if p_id is null then
 insert into public.company_continuity_processes(organization_id,title,area,procedure,competencies,decisions,rubric,owner_id,backup_id)
 values(p_org,trim(p_data->>'title'),p_data->>'area',p_data->>'procedure',p_data->>'competencies',p_data->'decisions',p_data->>'rubric',own,backup) returning id into result_id;
 else
 update public.company_continuity_processes set title=trim(p_data->>'title'),area=p_data->>'area',procedure=p_data->>'procedure',competencies=p_data->>'competencies',decisions=p_data->'decisions',rubric=p_data->>'rubric',owner_id=own,backup_id=backup,version=version+1,reviewed_by=null,reviewed_at=null,updated_at=now()
 where id=p_id and organization_id=p_org and version=p_version returning id into result_id;
 if result_id is null then raise exception 'CONFLICT';end if;
 end if;
 insert into public.client_core_audit(organization_id,actor_id,action,target_id) values(p_org,p_actor,'process_saved',result_id);
 return result_id;
end $$;
create function public.client_core_review(p_actor uuid,p_org uuid,p_id uuid,p_version integer) returns void
 language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.client_core_allowed(p_actor,p_org) then raise exception 'FORBIDDEN';end if;
 update public.company_continuity_processes p set reviewed_by=p_actor,reviewed_at=now()
 where id=p_id and organization_id=p_org and version=p_version
 and exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p.owner_id and m.active)
 and exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=p.backup_id and m.active);
 if not found then raise exception 'CONFLICT_OR_INACTIVE_BACKUP';end if;
 insert into public.client_core_audit(organization_id,actor_id,action,target_id) values(p_org,p_actor,'process_reviewed',p_id);
end $$;
-- RET-05: aggregate workforce changes, never individual reasons or messages.
alter table public.retention_alerts drop constraint retention_alerts_kind_check;
alter table public.retention_alerts add constraint retention_alerts_kind_check check(kind in ('renewal_due','contract_expired','low_seat_usage','team_inactive','learner_inactive','deal_stalled','workforce_reduction'));
create function codezero_private.client_workforce_signal() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.active and not new.active then
 insert into public.retention_alerts(kind,severity,organization_id,dedupe_key,detail)
 values('workforce_reduction','warning',new.organization_id,'workforce_reduction:'||new.organization_id::text||':'||to_char(now() at time zone 'UTC','YYYY-MM-DD'),jsonb_build_object('departures',1))
 on conflict(dedupe_key) do update set detail=jsonb_build_object('departures',coalesce((public.retention_alerts.detail->>'departures')::int,0)+1),resolved_at=null,resolved_by=null;
 end if;return new;
end $$;
revoke all on function codezero_private.client_workforce_signal() from public,anon,authenticated;
create trigger client_workforce_signal after update of active on public.organization_memberships for each row execute function codezero_private.client_workforce_signal();
-- Prevent concurrent creation of the same active sales contact without changing legacy rows.
create function codezero_private.crm_deduplicate_contact() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.email is not null then
 new.email:=lower(trim(new.email));
 perform pg_advisory_xact_lock(hashtextextended('crm-contact:'||new.email,0));
 if exists(select 1 from public.crm_contacts c join public.crm_accounts a on a.id=c.account_id where c.email=new.email and c.account_id<>new.account_id and a.stage<>'lost') then raise exception 'DUPLICATE_ACTIVE_CONTACT';end if;
 end if;return new;
end $$;
revoke all on function codezero_private.crm_deduplicate_contact() from public,anon,authenticated;
grant execute on function codezero_private.crm_deduplicate_contact() to service_role;
create trigger crm_contact_dedup before insert or update of email on public.crm_contacts for each row execute function codezero_private.crm_deduplicate_contact();
do $$ declare f record;begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'client_core_%' loop
 execute format('revoke all on function %s from public,anon,authenticated',f.signature);
 execute format('grant execute on function %s to service_role',f.signature);
 end loop;
end $$;

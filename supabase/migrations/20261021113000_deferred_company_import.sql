-- Deferred staging creates neither Auth accounts, memberships, seats nor email requests.
create table public.company_import_staging (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations,
 actor_id uuid not null references auth.users, request_id uuid not null, fingerprint text not null,
 file_name text not null check(length(file_name)<=200), created_at timestamptz not null default now(),
 unique(organization_id,actor_id,request_id)
);
create table public.company_import_rows (
 id uuid primary key default gen_random_uuid(),batch_id uuid not null references public.company_import_staging on delete cascade,
 organization_id uuid not null references public.organizations,created_by uuid not null references auth.users,
 email text not null check(length(email)<=200 and email=lower(trim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
 display_name text check(length(display_name)<=120),job_title text check(length(job_title)<=120),
 role text not null check(role in ('admin','manager','supervisor','learner')),team_id uuid,reports_to uuid,
 state text not null default 'pending' check(state in ('pending','queued','sending','sent','failed','cancelled','attention')),
 invitation_id uuid references public.organization_invitations,approved_by uuid references auth.users,
 version integer not null default 1,attempts integer not null default 0,next_attempt_at timestamptz,
 lease uuid,lease_until timestamptz,last_error text check(last_error in ('DELIVERY_UNAVAILABLE','PERMISSION_REVOKED','INVITATION_UNAVAILABLE','RETRY_LIMIT') or last_error is null),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(batch_id,email),foreign key(organization_id,team_id) references public.organization_teams(organization_id,id)
);
create unique index import_rows_pending_email on public.company_import_rows(organization_id,email) where state in ('pending','queued','sending','failed','attention');
create index import_rows_batch_idx on public.company_import_rows(batch_id);
create index import_rows_actor_idx on public.company_import_rows(created_by);
create index import_rows_approver_idx on public.company_import_rows(approved_by);
create index import_rows_reports_idx on public.company_import_rows(reports_to);
create index import_rows_invite_idx on public.company_import_rows(invitation_id);
create index import_rows_queue_idx on public.company_import_rows(next_attempt_at,created_at) where state in ('queued','sending','failed');
alter table public.company_import_staging enable row level security;
alter table public.company_import_rows enable row level security;
revoke all on public.company_import_staging,public.company_import_rows from public,anon,authenticated;
grant all on public.company_import_staging,public.company_import_rows to service_role;
create function public.stage_company_import(p_org uuid,p_actor uuid,p_request uuid,p_fingerprint text,p_file text,p_rows jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare b public.company_import_staging;r jsonb;team uuid;manager uuid;privileged boolean;
begin
 if p_request is null or p_fingerprint !~ '^[0-9a-f]{64}$' or jsonb_typeof(p_rows)<>'array' then raise exception 'INVALID_IMPORT';end if;
 perform 1 from public.organizations where id=p_org and active for update;if not found then raise exception 'FORBIDDEN';end if;
 select exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active' and m.role in ('owner','admin')) into privileged;
 select * into b from public.company_import_staging where organization_id=p_org and actor_id=p_actor and request_id=p_request;
 if b.id is not null then
  if b.fingerprint<>p_fingerprint then raise exception 'IDEMPOTENCY_CONFLICT';end if;
  if not privileged and exists(select 1 from public.company_import_rows x where x.batch_id=b.id and not public.company_can_invite(p_org,p_actor,x.team_id)) then raise exception 'FORBIDDEN';end if;
  return b.id;
 end if;
 if jsonb_array_length(p_rows) not between 1 and 500 then raise exception 'INVALID_IMPORT';end if;
 insert into public.company_import_staging(organization_id,actor_id,request_id,fingerprint,file_name) values(p_org,p_actor,p_request,p_fingerprint,left(p_file,200)) returning * into b;
 for r in select value from jsonb_array_elements(p_rows) loop
  team=null;manager=null;
  if nullif(r->>'team','') is not null then select id into team from public.organization_teams where organization_id=p_org and name=r->>'team';if team is null then raise exception 'UNKNOWN_TEAM';end if;end if;
  if not public.company_can_invite(p_org,p_actor,team) or (not privileged and coalesce(r->>'role','learner')<>'learner') then raise exception 'FORBIDDEN';end if;
  if nullif(r->>'reports_to_email','') is not null then
   select m.user_id into manager from public.organization_memberships m where m.organization_id=p_org and m.active and m.role<>'learner' and codezero_private.company_verified_email(m.user_id)=lower(r->>'reports_to_email');
   if manager is null then raise exception 'INVALID_MANAGER';end if;
  end if;
  if exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.active and codezero_private.company_verified_email(m.user_id)=r->>'email') then raise exception 'ALREADY_MEMBER';end if;
  insert into public.company_import_rows(batch_id,organization_id,created_by,email,display_name,job_title,role,team_id,reports_to)
  values(b.id,p_org,p_actor,r->>'email',nullif(r->>'display_name',''),nullif(r->>'job_title',''),coalesce(r->>'role','learner'),team,manager);
 end loop;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'import_staged',jsonb_build_object('batch',b.id,'rows',jsonb_array_length(p_rows)));
 return b.id;
end $$;
create function public.change_company_import_row(p_org uuid,p_actor uuid,p_row uuid,p_version integer,p_action text,p_email text default null,p_name text default null)
returns void language plpgsql security invoker set search_path='' as $$
declare r public.company_import_rows;
begin
 perform 1 from public.organizations where id=p_org for update;
 select * into r from public.company_import_rows where id=p_row and organization_id=p_org for update;
 if r.id is null or not public.company_can_invite(p_org,p_actor,r.team_id) or (r.created_by<>p_actor and not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_actor and active and role in ('owner','admin'))) then raise exception 'FORBIDDEN';end if;
 if r.version<>p_version then raise exception 'VERSION_CONFLICT';end if;
 if r.state not in ('pending','queued','failed','attention') then raise exception 'ROW_NOT_EDITABLE';end if;
 if p_action='edit' and r.state='pending' then
  update public.company_import_rows set email=lower(trim(p_email)),display_name=nullif(trim(p_name),''),version=version+1,updated_at=now() where id=r.id;
 elsif p_action='cancel' then
  if r.invitation_id is not null then perform public.revoke_company_invitation(p_org,p_actor,r.invitation_id);end if;
  update public.company_import_rows set state='cancelled',lease=null,lease_until=null,version=version+1,updated_at=now() where id=r.id;
 else raise exception 'INVALID_ACTION';end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'import_row_changed',jsonb_build_object('row',r.id,'action',p_action));
end $$;
-- Queue approval is an explicit customer action. Capacity/roles are rechecked by the existing RPC under the organization lock.
create function public.queue_company_import(p_org uuid,p_actor uuid,p_rows uuid[])
returns integer language plpgsql security invoker set search_path='' as $$
declare r public.company_import_rows;i uuid;n integer=0;
begin
 if p_rows is null or cardinality(p_rows) not between 1 and 500 then raise exception 'INVALID_SELECTION';end if;
 perform 1 from public.organizations where id=p_org and active for update;
 if (select count(*) from public.company_import_rows where id=any(p_rows) and organization_id=p_org)<>cardinality(p_rows) then raise exception 'FORBIDDEN';end if;
 for r in select * from public.company_import_rows where id=any(p_rows) and organization_id=p_org order by id for update loop
  if not public.company_can_invite(p_org,p_actor,r.team_id) or (r.created_by<>p_actor and not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_actor and active and role in ('owner','admin'))) then raise exception 'FORBIDDEN';end if;
  if r.state in ('queued','sending','sent') then continue;end if;
  if r.state not in ('pending','failed') then raise exception 'ROW_NOT_QUEUEABLE';end if;
  i=coalesce(r.invitation_id,public.create_company_invitation(p_org,p_actor,r.email,r.role,r.reports_to,r.team_id));
  if exists(select 1 from public.organization_invitations where id=i and (revoked_at is not null or expires_at<=now() or accepted_at is not null)) then raise exception 'INVITATION_UNAVAILABLE';end if;
  update public.organization_invitations set job_title=r.job_title,invited_name=r.display_name where id=i;
  update public.company_import_rows set invitation_id=i,state='queued',approved_by=p_actor,next_attempt_at=now(),version=version+1,last_error=null,updated_at=now() where id=r.id;
  n=n+1;
 end loop;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata) values(p_org,p_actor,'import_queue_approved',jsonb_build_object('rows',n));return n;
end $$;
-- One durable lease prevents duplicate workers; expired leases recover after crashes.
create function public.claim_company_import_delivery() returns setof public.company_import_rows language plpgsql security invoker set search_path='' as $$
declare r public.company_import_rows;
begin
 update public.company_import_rows set state='attention',last_error='RETRY_LIMIT',lease=null,lease_until=null where state='sending' and lease_until<now() and attempts>=8;
 select * into r from public.company_import_rows where ((state in ('queued','failed') and next_attempt_at<=now()) or (state='sending' and lease_until<now())) and attempts<8 order by next_attempt_at,id for update skip locked limit 1;
 if r.id is null then return;end if;
 if not public.company_can_invite(r.organization_id,r.approved_by,r.team_id) then
  update public.company_import_rows set state='attention',last_error='PERMISSION_REVOKED',updated_at=now() where id=r.id;return;
 end if;
 update public.company_import_rows set state='sending',lease=gen_random_uuid(),lease_until=now()+interval '2 minutes',attempts=attempts+1,updated_at=now() where id=r.id returning * into r;
 return next r;
end $$;
create function public.finish_company_import_delivery(p_row uuid,p_lease uuid,p_outcome text) returns void language plpgsql security invoker set search_path='' as $$
declare r public.company_import_rows;
begin
 select * into r from public.company_import_rows where id=p_row and lease=p_lease and state='sending' for update;if r.id is null then return;end if;
 if p_outcome not in ('queued','prepared','failed','unavailable') then raise exception 'INVALID_OUTCOME';end if;
 update public.company_import_rows set state=case when p_outcome='queued' then 'sent' when p_outcome='unavailable' or attempts>=8 then 'attention' else 'failed' end,
 next_attempt_at=now()+make_interval(secs=>least(86400,3600*power(2,least(attempts-1,5))::integer)),
 last_error=case when p_outcome='queued' then null when p_outcome='unavailable' then 'INVITATION_UNAVAILABLE' when attempts>=8 then 'RETRY_LIMIT' else 'DELIVERY_UNAVAILABLE' end,
 lease=null,lease_until=null,version=version+1,updated_at=now() where id=r.id;
end $$;
revoke all on function public.stage_company_import(uuid,uuid,uuid,text,text,jsonb),public.change_company_import_row(uuid,uuid,uuid,integer,text,text,text),public.queue_company_import(uuid,uuid,uuid[]),public.claim_company_import_delivery(),public.finish_company_import_delivery(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.stage_company_import(uuid,uuid,uuid,text,text,jsonb),public.change_company_import_row(uuid,uuid,uuid,integer,text,text,text),public.queue_company_import(uuid,uuid,uuid[]),public.claim_company_import_delivery(),public.finish_company_import_delivery(uuid,uuid,text) to service_role;

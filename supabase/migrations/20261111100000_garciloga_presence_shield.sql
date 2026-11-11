-- Garciloga Presence Shield: per-office opt-in, no subscriptions or external services.
-- Default configuration: secure GPS + dynamic QR, 50 m, alerts, offline review.
create table public.tt_presence_settings (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 branch_id uuid not null references public.tt_branches(id) on delete cascade,
 enabled boolean not null default false,
 mode text not null default 'GPS_QR' check(mode='GPS_QR'),
 radius_meters integer not null default 50 check(radius_meters between 10 and 300),
 gps_accuracy_limit_meters integer not null default 35 check(gps_accuracy_limit_meters between 10 and 100),
 alerts_enabled boolean not null default true,
 offline_policy text not null default 'PROVISIONAL_REVIEW' check(offline_policy='PROVISIONAL_REVIEW'),
 updated_at timestamptz not null default now(),
 updated_by uuid,
 primary key(organization_id,branch_id)
);
create index tt_presence_settings_enabled on public.tt_presence_settings(organization_id,branch_id) where enabled;

create table public.tt_presence_challenges (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 branch_id uuid not null references public.tt_branches(id) on delete cascade,
 token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 issued_by uuid not null,
 issued_at timestamptz not null default now(),
 expires_at timestamptz not null,
 check(expires_at > issued_at and expires_at <= issued_at + interval '45 seconds')
);
create index tt_presence_challenges_lookup on public.tt_presence_challenges(organization_id,branch_id,expires_at desc);
create index tt_presence_challenges_expiry on public.tt_presence_challenges(expires_at);

create table public.tt_presence_checks (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 branch_id uuid not null references public.tt_branches(id) on delete cascade,
 employee_id uuid not null,
 client_punch_id text not null check(length(client_punch_id) between 8 and 80),
 work_session_id uuid,
 challenge_id uuid,
 status text not null check(status in ('VERIFIED','PENDING_REVIEW','EXCEPTION_APPROVED','REJECTED')),
 method text not null check(method in ('GPS_DYNAMIC_QR','OFFLINE_PROVISIONAL')),
 reason text not null check(length(reason) between 2 and 100),
 accuracy_meters integer,
 distance_meters integer,
 recorded_at_utc timestamptz not null,
 created_at timestamptz not null default now(),
 reviewed_by uuid,
 reviewed_at timestamptz,
 review_comment text,
 unique(organization_id,employee_id,client_punch_id),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id),
 check((status='VERIFIED' and method='GPS_DYNAMIC_QR' and challenge_id is not null and
   accuracy_meters is not null and distance_meters is not null)
   or (status<>'VERIFIED'))
);
create unique index tt_presence_one_use_per_employee
 on public.tt_presence_checks(organization_id,employee_id,challenge_id) where challenge_id is not null;
create index tt_presence_pending_by_office
 on public.tt_presence_checks(organization_id,branch_id,created_at desc) where status='PENDING_REVIEW';
create index tt_presence_by_employee on public.tt_presence_checks(organization_id,employee_id,created_at desc);

create table public.tt_presence_review_actions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 check_id uuid not null references public.tt_presence_checks(id),
 actor_id uuid not null,
 decision text not null check(decision in ('APPROVE_EXCEPTION','REJECT_EXCEPTION')),
 reason text not null check(length(btrim(reason)) between 10 and 500),
 created_at timestamptz not null default now(),
 unique(check_id)
);
create index tt_presence_review_actions_org on public.tt_presence_review_actions(organization_id,created_at desc);
create function codezero_private.tt_presence_immutable() returns trigger
 language plpgsql set search_path='' as $$
begin
 raise exception 'PRESENCE_AUDIT_IMMUTABLE' using errcode='42501';
end $$;
create trigger tt_presence_audit_no_change before update or delete on public.tt_presence_review_actions
 for each row execute function codezero_private.tt_presence_immutable();

do $$ declare name text; begin
 foreach name in array array['tt_presence_settings','tt_presence_challenges','tt_presence_checks','tt_presence_review_actions'] loop
   execute format('alter table public.%I enable row level security',name);
   execute format('revoke all on public.%I from PUBLIC,anon,authenticated',name);
   execute format('grant select,insert,update,delete on public.%I to service_role',name);
 end loop;
end $$;

create function codezero_private.tt_presence_notice() returns trigger
 language plpgsql security definer set search_path='' as $$
declare recipient uuid; subject_user uuid; title_text text; notice_kind text; enabled_alert boolean;
begin
 select e.user_id into subject_user from public.tt_employees e
  where e.organization_id=new.organization_id and e.id=new.employee_id;
 if tg_op='INSERT' and new.status='PENDING_REVIEW' then
  select s.alerts_enabled into enabled_alert from public.tt_presence_settings s
    where s.organization_id=new.organization_id and s.branch_id=new.branch_id;
  if enabled_alert is true then
   for recipient in
    select m.user_id from public.organization_memberships m
     where m.organization_id=new.organization_id and m.active
       and m.user_id is distinct from subject_user and
       (m.role in ('owner','admin') or m.user_id=(
         select worker.reports_to from public.organization_memberships worker
          where worker.organization_id=m.organization_id and worker.user_id=subject_user and worker.active))
   loop
     insert into public.business_ops_notifications
       (organization_id,recipient_id,kind,resource_type,resource_id,title)
     values(new.organization_id,recipient,'time_tracking.presence.todo','presence_check',new.id,
        'Clock In provisional: verificar presencia en oficina') on conflict do nothing;
   end loop;
  end if;
 elsif tg_op='UPDATE' and old.status='PENDING_REVIEW' and new.status in ('EXCEPTION_APPROVED','REJECTED') then
  notice_kind:=case when new.status='EXCEPTION_APPROVED' then 'time_tracking.presence.approved' else 'time_tracking.presence.rejected' end;
  title_text:=case when new.status='EXCEPTION_APPROVED' then
    'RH revisó tu entrada provisional' else 'RH rechazó la excepción de presencia; revisa tu asistencia' end;
  if subject_user is not null then
   insert into public.business_ops_notifications
      (organization_id,recipient_id,kind,resource_type,resource_id,title)
   values(new.organization_id,subject_user,notice_kind,'presence_check',new.id,title_text)
   on conflict do nothing;
  end if;
 end if;
 return new;
end $$;
create trigger tt_presence_notify after insert or update of status
 on public.tt_presence_checks for each row execute function codezero_private.tt_presence_notice();

create function public.tt_presence_review_decide(p_org uuid,p_check uuid,p_actor uuid,p_action text,p_comment text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.tt_presence_checks%rowtype; subject uuid; reviewer_role text; manager_id uuid; final_status text;
begin
 if p_org is null or p_check is null or p_actor is null or p_action not in ('APPROVE_EXCEPTION','REJECT_EXCEPTION')
   or length(btrim(coalesce(p_comment,''))) not between 10 and 500
 then raise exception 'PRESENCE_REVIEW_INVALID' using errcode='23514'; end if;
 select * into r from public.tt_presence_checks where organization_id=p_org and id=p_check for update;
 if not found then raise exception 'PRESENCE_REVIEW_NOT_FOUND' using errcode='23514'; end if;
 if r.status<>'PENDING_REVIEW' then raise exception 'PRESENCE_ALREADY_REVIEWED' using errcode='23514'; end if;
 select e.user_id into subject from public.tt_employees e
   where e.organization_id=p_org and e.id=r.employee_id;
 if subject=p_actor then raise exception 'PRESENCE_SELF_REVIEW_FORBIDDEN' using errcode='42501';end if;
 select m.role into reviewer_role from public.organization_memberships m
   where m.organization_id=p_org and m.user_id=p_actor and m.active;
 select m.reports_to into manager_id from public.organization_memberships m
   where m.organization_id=p_org and m.user_id=subject and m.active;
 if reviewer_role not in ('owner','admin') and
   not (reviewer_role in ('manager','supervisor') and manager_id=p_actor)
 then raise exception 'PRESENCE_REVIEWER_FORBIDDEN' using errcode='42501';end if;
 final_status:=case when p_action='APPROVE_EXCEPTION' then 'EXCEPTION_APPROVED' else 'REJECTED' end;
 update public.tt_presence_checks set status=final_status,reviewed_by=p_actor,
  reviewed_at=clock_timestamp(),review_comment=btrim(p_comment) where id=p_check;
 insert into public.tt_presence_review_actions(organization_id,check_id,actor_id,decision,reason)
  values(p_org,p_check,p_actor,p_action,btrim(p_comment));
 -- Attendance punches and payable time are immutable evidence; never erase worked hours.
 return jsonb_build_object('checkId',p_check,'status',final_status);
end $$;

revoke all on function codezero_private.tt_presence_immutable(),codezero_private.tt_presence_notice()
 from public,anon,authenticated,service_role;
revoke all on function public.tt_presence_review_decide(uuid,uuid,uuid,text,text)
 from public,anon,authenticated;
grant execute on function public.tt_presence_review_decide(uuid,uuid,uuid,text,text) to service_role;

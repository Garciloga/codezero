-- Supervised recovery of offline punches that a device kept after the person lost company access.
-- A submission is evidence for HR, never an accepted punch: it does not create sessions,
-- timecards or payroll effects. HR records an immutable disposition (RESOLVED / DISMISSED).
begin;
create table public.tt_offline_recovery_submissions(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 employee_id uuid not null,
 submitted_by uuid not null,
 punches jsonb not null check(jsonb_typeof(punches)='array' and jsonb_array_length(punches) between 1 and 200),
 punch_count integer not null check(punch_count between 1 and 200),
 first_recorded_at timestamptz not null,
 last_recorded_at timestamptz not null check(last_recorded_at>=first_recorded_at),
 payload_sha256 text not null check(payload_sha256 ~ '^[0-9a-f]{64}$'),
 status text not null default 'PENDING' check(status in ('PENDING','RESOLVED','DISMISSED')),
 reviewed_by uuid, reviewed_at timestamptz,
 review_comment text check(review_comment is null or length(review_comment) between 5 and 1000),
 created_at timestamptz not null default now(),
 check((status='PENDING')=(reviewed_by is null and reviewed_at is null and review_comment is null)),
 unique(organization_id,employee_id,payload_sha256),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id)
);
create index tt_offline_recovery_pending_idx on public.tt_offline_recovery_submissions(organization_id,created_at,id) where status='PENDING';
create index tt_offline_recovery_employee_idx on public.tt_offline_recovery_submissions(organization_id,employee_id,created_at desc);
alter table public.tt_offline_recovery_submissions enable row level security;
revoke all on public.tt_offline_recovery_submissions from anon,authenticated;
grant select,insert,update on public.tt_offline_recovery_submissions to service_role;

-- Evidence never changes; the only allowed write is one PENDING → decision transition.
create function codezero_private.tt_offline_recovery_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then raise exception 'APPEND_ONLY:tt_offline_recovery_submissions' using errcode='42501';end if;
 if old.status<>'PENDING' or new.status='PENDING'
  or (new.id,new.organization_id,new.employee_id,new.submitted_by,new.punches,new.punch_count,
      new.first_recorded_at,new.last_recorded_at,new.payload_sha256,new.created_at)
   is distinct from
     (old.id,old.organization_id,old.employee_id,old.submitted_by,old.punches,old.punch_count,
      old.first_recorded_at,old.last_recorded_at,old.payload_sha256,old.created_at)
 then raise exception 'OFFLINE_RECOVERY_IMMUTABLE' using errcode='42501';end if;
 return new;
end $$;
create trigger tt_offline_recovery_guard before update or delete on public.tt_offline_recovery_submissions
for each row execute function codezero_private.tt_offline_recovery_guard();

-- Called by the API after it validated and hashed the device queue. Only a person whose
-- employee record or membership is inactive can file; active employees sync normally.
-- The queue key names the employee it was captured for; a shared browser cannot file another
-- person's marks under the signed-in account.
create function public.tt_submit_offline_recovery(p_org uuid,p_user uuid,p_expected_employee uuid,p_punches jsonb,p_sha text,
 p_first timestamptz,p_last timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_employee uuid;v_active boolean;v_row public.tt_offline_recovery_submissions;v_pending integer;
begin
 select e.id,e.active and exists(select 1 from public.organization_memberships m
   where m.organization_id=p_org and m.user_id=p_user and m.active)
 into v_employee,v_active from public.tt_employees e
 where e.organization_id=p_org and e.user_id=p_user for update;
 if v_employee is null or v_employee<>p_expected_employee then raise exception 'NOT_AN_EMPLOYEE';end if;
 if v_active then raise exception 'EMPLOYEE_ACTIVE';end if;
 select * into v_row from public.tt_offline_recovery_submissions
 where organization_id=p_org and employee_id=v_employee and payload_sha256=p_sha;
 if found then
  return jsonb_build_object('id',v_row.id,'status',v_row.status,'punchCount',v_row.punch_count,'replayed',true);
 end if;
 select count(*) into v_pending from public.tt_offline_recovery_submissions
 where organization_id=p_org and employee_id=v_employee and status='PENDING';
 if v_pending>=5 then raise exception 'OFFLINE_RECOVERY_LIMIT';end if;
 insert into public.tt_offline_recovery_submissions(organization_id,employee_id,submitted_by,punches,punch_count,
  first_recorded_at,last_recorded_at,payload_sha256)
 values(p_org,v_employee,p_user,p_punches,jsonb_array_length(p_punches),p_first,p_last,p_sha)
 returning * into v_row;
 return jsonb_build_object('id',v_row.id,'status',v_row.status,'punchCount',v_row.punch_count,'replayed',false);
end $$;

-- HR disposition. Former reporting lines are cleared at offboarding, so only owner/admin decide.
create function public.tt_review_offline_recovery(p_org uuid,p_actor uuid,p_id uuid,p_decision text,p_comment text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_row public.tt_offline_recovery_submissions;v_owner uuid;
begin
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org
  and m.user_id=p_actor and m.active and m.role in ('owner','admin')) then raise exception 'FORBIDDEN';end if;
 if p_decision not in ('RESOLVED','DISMISSED') then raise exception 'INVALID_DECISION';end if;
 if p_comment is null or length(btrim(p_comment)) not between 5 and 1000 then raise exception 'COMMENT_REQUIRED';end if;
 select * into v_row from public.tt_offline_recovery_submissions where organization_id=p_org and id=p_id for update;
 if not found then raise exception 'NOT_FOUND';end if;
 select user_id into v_owner from public.tt_employees where organization_id=p_org and id=v_row.employee_id;
 if v_owner=p_actor then raise exception 'SELF_REVIEW_FORBIDDEN';end if;
 if v_row.status<>'PENDING' then raise exception 'ALREADY_REVIEWED';end if;
 update public.tt_offline_recovery_submissions set status=p_decision,reviewed_by=p_actor,reviewed_at=now(),
  review_comment=btrim(p_comment) where id=p_id returning * into v_row;
 return jsonb_build_object('id',v_row.id,'status',v_row.status,'reviewedAt',v_row.reviewed_at);
end $$;
revoke all on function public.tt_submit_offline_recovery(uuid,uuid,uuid,jsonb,text,timestamptz,timestamptz),
 public.tt_review_offline_recovery(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.tt_submit_offline_recovery(uuid,uuid,uuid,jsonb,text,timestamptz,timestamptz),
 public.tt_review_offline_recovery(uuid,uuid,uuid,text,text) to service_role;
commit;

-- Candidate schema for review/local validation. NOT a numbered migration.
-- Do not execute on a hosted project. Generate the official migration with the
-- installed Supabase CLI after local verification and reconciliation with main.
begin;

create table public.tt_employee_presence_policy_versions (
 organization_id uuid not null,
 employee_id uuid not null,
 version bigint not null check (version > 0),
 mode text not null check (mode in ('REQUIRED','NOT_REQUIRED','INHERIT')),
 created_by uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 primary key (organization_id,employee_id,version),
 foreign key (organization_id,employee_id)
  references public.tt_employees(organization_id,id)
);
create table public.tt_employee_presence_policy_branches (
 organization_id uuid not null,
 employee_id uuid not null,
 version bigint not null,
 branch_id uuid not null,
 primary key (organization_id,employee_id,version,branch_id),
 foreign key (organization_id,employee_id,version)
  references public.tt_employee_presence_policy_versions(organization_id,employee_id,version),
 foreign key (organization_id,branch_id)
  references public.tt_branches(organization_id,id)
);
alter table public.tt_employee_presence_policy_versions enable row level security;
alter table public.tt_employee_presence_policy_branches enable row level security;
revoke all on public.tt_employee_presence_policy_versions,public.tt_employee_presence_policy_branches
 from public,anon,authenticated,service_role;
grant select,insert on public.tt_employee_presence_policy_versions,public.tt_employee_presence_policy_branches to service_role;
create index tt_employee_presence_policy_branch_lookup_idx
 on public.tt_employee_presence_policy_branches(organization_id,branch_id);

-- Service-only entrypoint. Actor comes from the authenticated application session.
-- Lock employee and actor membership; expected version rejects stale updates.
create function public.tt_replace_employee_presence_policy(
 p_org uuid,p_actor uuid,p_employee uuid,p_expected_version bigint,p_mode text,p_branches uuid[]
) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare
 v_version bigint;
 v_next bigint;
begin
 if p_org is null or p_actor is null or p_employee is null or p_expected_version is null
    or p_expected_version < 0 or p_mode is null or p_mode not in ('REQUIRED','NOT_REQUIRED','INHERIT')
    or p_branches is null or cardinality(p_branches)>100
    or (p_mode='REQUIRED' and cardinality(p_branches)=0)
    or (p_mode='INHERIT' and cardinality(p_branches)<>0)
    or array_position(p_branches,null::uuid) is not null
    or cardinality(p_branches)<>(select count(distinct x) from unnest(p_branches) as t(x))
 then raise exception 'INVALID_PRESENCE_POLICY'; end if;

 perform 1 from public.organization_memberships m
 where m.organization_id=p_org and m.user_id=p_actor and m.active and m.role in ('owner','admin')
 for share;
 if not found then raise exception 'FORBIDDEN'; end if;

 perform 1 from public.tt_employees e where e.organization_id=p_org and e.id=p_employee and e.active for update;
 if not found then raise exception 'EMPLOYEE_UNAVAILABLE'; end if;

 select coalesce(max(v.version),0) into v_version
 from public.tt_employee_presence_policy_versions v
 where v.organization_id=p_org and v.employee_id=p_employee;
 if v_version<>p_expected_version then raise exception 'PRESENCE_POLICY_VERSION_CONFLICT'; end if;

 -- Lock branch and active presence settings during the write. Revalidate at punch time.
 perform 1 from public.tt_branches b
 where b.organization_id=p_org and b.id=any(p_branches) and b.active
 order by b.id for share;
 if (select count(*) from public.tt_branches b where b.organization_id=p_org and b.id=any(p_branches) and b.active)<>cardinality(p_branches)
 then raise exception 'BRANCH_NOT_AUTHORIZED'; end if;
 if p_mode='REQUIRED' then
  perform 1 from public.tt_presence_settings s
  where s.organization_id=p_org and s.branch_id=any(p_branches) and s.enabled
  order by s.branch_id for share;
  if (select count(*) from public.tt_presence_settings s where s.organization_id=p_org and s.branch_id=any(p_branches) and s.enabled)<>cardinality(p_branches)
  then raise exception 'BRANCH_PRESENCE_NOT_CONFIGURED'; end if;
 end if;

 v_next:=v_version+1;
 insert into public.tt_employee_presence_policy_versions(organization_id,employee_id,version,mode,created_by)
 values(p_org,p_employee,v_next,p_mode,p_actor);
 insert into public.tt_employee_presence_policy_branches(organization_id,employee_id,version,branch_id)
 select p_org,p_employee,v_next,x from unnest(p_branches) as t(x);
 return v_next;
end;
$$;
revoke all on function public.tt_replace_employee_presence_policy(uuid,uuid,uuid,bigint,text,uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.tt_replace_employee_presence_policy(uuid,uuid,uuid,bigint,text,uuid[]) to service_role;

-- One snapshot: explicit INHERIT / no version is distinct from query failure.
-- Service-only; API must authorize the employee or kiosk before calling.
create function public.tt_read_employee_presence_policy(p_org uuid,p_employee uuid)
returns jsonb
language sql stable security invoker set search_path = '' as $$
 select jsonb_build_object(
  'employee',jsonb_build_object('id',e.id,'organization_id',e.organization_id,'active',e.active),
  'version',coalesce(v.version,0),
  'mode',coalesce(v.mode,'INHERIT'),
  'branches',coalesce((
   select jsonb_agg(jsonb_build_object(
    'id',b.id,'organization_id',b.organization_id,'active',b.active,
    'presence_enabled',coalesce(s.enabled,false)) order by b.id)
   from public.tt_employee_presence_policy_branches a
   join public.tt_branches b on b.organization_id=a.organization_id and b.id=a.branch_id
   left join public.tt_presence_settings s on s.organization_id=b.organization_id and s.branch_id=b.id
   where a.organization_id=e.organization_id and a.employee_id=e.id and a.version=v.version
  ),'[]'::jsonb))
 from public.tt_employees e
 left join lateral (
  select pv.version,pv.mode from public.tt_employee_presence_policy_versions pv
  where pv.organization_id=e.organization_id and pv.employee_id=e.id order by pv.version desc limit 1
 ) v on true
 where e.organization_id=p_org and e.id=p_employee;
$$;
revoke all on function public.tt_read_employee_presence_policy(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.tt_read_employee_presence_policy(uuid,uuid) to service_role;
commit;

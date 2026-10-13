-- SANDBOX ONLY. Apply after 20261011110000_course_assignment_drafts.sql.
-- Extends the existing team/course draft workflow; never writes published learning progress.
alter table public.organization_course_assignment_drafts
  add column if not exists updated_by uuid references public.profiles(id);

create index if not exists draft_course_org_recent_idx
  on public.organization_course_assignment_drafts(organization_id,updated_at desc,id desc);
create index if not exists draft_course_team_idx
  on public.organization_course_assignment_drafts(organization_id,team_id,status);

create table if not exists public.organization_course_assignment_events_drafts(
 id bigint generated always as identity primary key,
 assignment_id uuid not null references public.organization_course_assignment_drafts(id) on delete cascade,
 organization_id uuid not null,
 user_id uuid not null,
 actor_id uuid not null references public.profiles(id),
 event_type text not null check(event_type in ('assigned','updated','revoked')),
 old_status text,
 new_status text not null,
 course_key text not null,
 competency text not null,
 emphasis text not null,
 due_at date not null,
 created_at timestamptz not null default now()
);
create index if not exists draft_course_events_org_idx
 on public.organization_course_assignment_events_drafts(organization_id,created_at desc);
alter table public.organization_course_assignment_events_drafts enable row level security;
revoke all on public.organization_course_assignment_events_drafts from public,anon,authenticated;
grant select,insert on public.organization_course_assignment_events_drafts to service_role;
grant usage,select on sequence public.organization_course_assignment_events_drafts_id_seq to service_role;

create or replace function public.audit_draft_course_assignment()
returns trigger language plpgsql set search_path=pg_catalog,public,pg_temp as $$
declare event_action text;
begin
 if tg_op='UPDATE' and
    row(new.status,new.team_id,new.emphasis,new.due_at,new.created_by)
    is not distinct from
    row(old.status,old.team_id,old.emphasis,old.due_at,old.created_by)
 then return new; end if;
 event_action=case when tg_op='INSERT' then 'assigned'
   when new.status='revoked' and old.status is distinct from new.status then 'revoked'
   else 'updated' end;
 insert into public.organization_course_assignment_events_drafts
  (assignment_id,organization_id,user_id,actor_id,event_type,old_status,new_status,course_key,competency,emphasis,due_at)
 values(new.id,new.organization_id,new.user_id,
   case when new.status='revoked' then coalesce(new.updated_by,new.created_by) else new.created_by end,
   event_action,case when tg_op='INSERT' then null else old.status end,
   new.status,new.course_key,new.competency,new.emphasis,new.due_at);
 return new;
end$$;
drop trigger if exists audit_draft_course_assignment_trigger on public.organization_course_assignment_drafts;
create trigger audit_draft_course_assignment_trigger
 after insert or update on public.organization_course_assignment_drafts
 for each row execute function public.audit_draft_course_assignment();
revoke all on function public.audit_draft_course_assignment() from public,anon,authenticated;

-- Every row returned by this function is independently checked against the actor's
-- current active membership, direct-report chain or explicit can_assign_courses grant.
-- In particular can_view and can_invite never confer course assignment access.
create or replace function public.list_draft_course_assignments(
 p_org uuid,p_actor uuid,p_limit int default 100,p_offset int default 0
) returns table(
 assignment_id uuid,user_id uuid,display_name text,team_id uuid,team_name text,
 course_key text,competency text,emphasis text,due_at date,status text,
 created_at timestamptz,updated_at timestamptz,
 submitted_phases bigint,approved_phases bigint,changes_requested_phases bigint
)
language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
declare actor_role text;
begin
 if p_org is null or p_actor is null or p_limit is null or p_limit not between 1 and 200
   or p_offset is null or p_offset<0 or p_offset>10000
 then raise exception 'INVALID_LIST_REQUEST';end if;
 select m.role into actor_role from public.organization_memberships m
 join public.profiles p on p.id=m.user_id and p.status='active'
 where m.organization_id=p_org and m.user_id=p_actor and m.active;
 if actor_role is null or actor_role not in ('owner','admin','manager','supervisor')
 then raise exception 'NOT_AUTHORIZED';end if;
 return query
 select a.id,a.user_id,m.display_name,t.id,t.name,a.course_key,a.competency,a.emphasis,
        a.due_at,a.status,a.created_at,a.updated_at,
        coalesce(dp.submitted,0),coalesce(dp.approved,0),coalesce(dp.needs_changes,0)
 from public.organization_course_assignment_drafts a
 join public.organization_memberships m on m.organization_id=a.organization_id and m.user_id=a.user_id
 join public.profiles p on p.id=m.user_id
 left join public.organization_teams t on t.organization_id=a.organization_id and t.id=a.team_id
 left join lateral (
   select count(*) filter(where d.status='submitted') as submitted,
          count(*) filter(where d.status='approved') as approved,
          count(*) filter(where d.status='needs_changes') as needs_changes
   from public.organization_course_decision_drafts d where d.assignment_id=a.id
 ) dp on true
 where a.organization_id=p_org
 and (actor_role in ('owner','admin')
  or (m.active and p.status='active' and
    (m.reports_to=p_actor or exists(
      select 1 from public.organization_team_members tm
      join public.organization_team_grants g
        on g.organization_id=tm.organization_id and g.team_id=tm.team_id
      where tm.organization_id=p_org and tm.user_id=a.user_id
        and g.user_id=p_actor and g.can_assign_courses=true
    ))))
 order by a.updated_at desc,a.id desc limit p_limit offset p_offset;
end$$;
revoke all on function public.list_draft_course_assignments(uuid,uuid,int,int)
 from public,anon,authenticated;
grant execute on function public.list_draft_course_assignments(uuid,uuid,int,int) to service_role;

create or replace function public.revoke_draft_course_assignment(
 p_org uuid,p_actor uuid,p_assignment uuid
) returns boolean
language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
declare actor_role text;target record;
begin
 if p_org is null or p_actor is null or p_assignment is null
 then raise exception 'INVALID_REVOKE_REQUEST';end if;
 select m.role into actor_role from public.organization_memberships m
 join public.profiles p on p.id=m.user_id and p.status='active'
 where m.organization_id=p_org and m.user_id=p_actor and m.active;
 if actor_role is null or actor_role not in ('owner','admin','manager','supervisor')
 then raise exception 'NOT_AUTHORIZED';end if;
 select a.id,a.status,a.user_id,m.reports_to,m.active,p.status as profile_status
 into target
 from public.organization_course_assignment_drafts a
 join public.organization_memberships m on m.organization_id=a.organization_id and m.user_id=a.user_id
 join public.profiles p on p.id=m.user_id
 where a.organization_id=p_org and a.id=p_assignment
 for update of a;
 if not found then raise exception 'ASSIGNMENT_NOT_FOUND';end if;
 if actor_role not in ('owner','admin') and (
     not target.active or target.profile_status<>'active'
     or not (coalesce(target.reports_to=p_actor,false) or exists(
      select 1 from public.organization_team_members tm
      join public.organization_team_grants g on g.organization_id=tm.organization_id and g.team_id=tm.team_id
      where tm.organization_id=p_org and tm.user_id=target.user_id
       and g.user_id=p_actor and g.can_assign_courses=true
    )))
 then raise exception 'OUT_OF_SCOPE';end if;
 if target.status='revoked' then return false;end if;
 update public.organization_course_assignment_drafts
  set status='revoked',updated_by=p_actor,updated_at=now()
  where id=p_assignment and organization_id=p_org;
 return true;
end$$;
revoke all on function public.revoke_draft_course_assignment(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.revoke_draft_course_assignment(uuid,uuid,uuid) to service_role;

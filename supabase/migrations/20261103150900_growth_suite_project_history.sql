-- ProjectProof audit journal: generated transactionally from project writes.
-- No client can insert, edit or delete history. QA first; never auto-certifies work.
alter table public.suite_enterprise_projects
 add column if not exists last_actor_id uuid references public.profiles(id);

create table if not exists public.suite_enterprise_project_events (
 id bigint generated always as identity primary key,
 project_id uuid not null references public.suite_enterprise_projects(id) on delete cascade,
 organization_id uuid not null references public.organizations(id) on delete cascade,
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('created','evidence_submitted','changes_requested','approved','cancelled')),
 from_state text,
 to_state text not null,
 project_revision integer not null check(project_revision>0),
 evidence_snapshot text not null default '' check(char_length(evidence_snapshot)<=5000),
 review_snapshot text not null default '' check(char_length(review_snapshot)<=2000),
 occurred_at timestamptz not null default now(),
 unique(project_id,project_revision)
);
create index if not exists suite_project_events_org_project on public.suite_enterprise_project_events(organization_id,project_id,project_revision desc);
alter table public.suite_enterprise_project_events enable row level security;
create policy "Project event reader follows original project privacy" on public.suite_enterprise_project_events
 for select to authenticated using (
 exists(select 1 from public.suite_enterprise_projects p
 where p.id=suite_enterprise_project_events.project_id
 and p.organization_id=suite_enterprise_project_events.organization_id)
);
revoke all privileges on public.suite_enterprise_project_events from public,anon,authenticated;
grant select on public.suite_enterprise_project_events to authenticated;
grant all privileges on public.suite_enterprise_project_events to service_role;

create or replace function public.suite_capture_project_event()
returns trigger language plpgsql security invoker set search_path='' as $$
declare next_action text; who uuid;
begin
 if tg_op='UPDATE' and new.revision=old.revision then return new; end if;
 who:=new.last_actor_id;
 if who is null then raise exception 'PROJECT_EVENT_ACTOR_REQUIRED'; end if;
 if tg_op='INSERT' then
  next_action:='created';
 else
  next_action:=case new.state
   when 'submitted' then 'evidence_submitted'
   when 'changes_requested' then 'changes_requested'
   when 'approved' then 'approved'
   when 'cancelled' then 'cancelled'
   else null end;
 end if;
 if next_action is null then raise exception 'INVALID_PROJECT_TRANSITION';end if;
 insert into public.suite_enterprise_project_events
 (project_id,organization_id,actor_id,action,from_state,to_state,project_revision,evidence_snapshot,review_snapshot)
 values(new.id,new.organization_id,who,next_action,
 case when tg_op='INSERT' then null else old.state end,
 new.state,new.revision,new.evidence,new.review_note);
 return new;
end $$;
revoke all on function public.suite_capture_project_event() from public,anon,authenticated;
drop trigger if exists suite_project_audit on public.suite_enterprise_projects;
create trigger suite_project_audit after insert or update on public.suite_enterprise_projects
 for each row execute function public.suite_capture_project_event();

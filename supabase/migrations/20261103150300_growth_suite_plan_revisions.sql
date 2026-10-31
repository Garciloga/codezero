-- GrowthPlan amendments: manager proposes, employee accepts or comments, in one transaction.
-- QA first. Never auto-assigns practice when an amendment is only suggested.
create table if not exists public.suite_growth_amendments (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 plan_id uuid not null references public.learning_development_plans(id) on delete cascade,
 user_id uuid not null references public.profiles(id),
 proposed_by uuid not null references public.profiles(id),
 expected_revision integer not null check (expected_revision>0),
 goals jsonb not null check (jsonb_typeof(goals)='array' and jsonb_array_length(goals) between 1 and 3),
 due_at timestamptz not null,
 state text not null default 'proposed' check(state in ('proposed','accepted','commented','cancelled')),
 response_comment text not null default '' check(char_length(response_comment)<=2000),
 created_at timestamptz not null default now(),
 responded_at timestamptz,
 constraint suite_growth_amendment_people check(user_id<>proposed_by)
);
create unique index if not exists suite_growth_only_one_pending_amendment on public.suite_growth_amendments(plan_id) where state='proposed';
create index if not exists suite_growth_amendments_owner on public.suite_growth_amendments(organization_id,user_id,created_at desc);
alter table public.suite_growth_amendments enable row level security;
create policy "growth revision owner and managing leader read" on public.suite_growth_amendments
for select to authenticated using (
 exists(select 1 from public.organization_memberships m where m.organization_id=suite_growth_amendments.organization_id
 and m.user_id=(select auth.uid()) and m.active)
 and exists(select 1 from public.learning_development_plans p where p.id=suite_growth_amendments.plan_id
 and p.organization_id=suite_growth_amendments.organization_id and p.user_id=suite_growth_amendments.user_id)
 and (user_id=(select auth.uid()) or (proposed_by=(select auth.uid()) and exists(
 select 1 from codezero_private.organization_access a
 where a.organization_id=suite_growth_amendments.organization_id
 and a.viewer_id=(select auth.uid()) and a.target_id=suite_growth_amendments.user_id)))
);
revoke all privileges on table public.suite_growth_amendments from public,anon,authenticated;
grant select on table public.suite_growth_amendments to authenticated;
grant all privileges on table public.suite_growth_amendments to service_role;

create or replace function public.suite_propose_growth_amendment(
 p_org uuid,p_actor uuid,p_plan uuid,p_goals jsonb,p_due timestamptz,p_expected integer
) returns uuid language plpgsql security invoker set search_path='' as $$
declare p public.learning_development_plans;g jsonb;keys text[]='{}';revision_id uuid;
begin
 if current_setting('role',true)<>'service_role'
 or not exists(select 1 from public.profiles where id=p_actor and status='active')
 or not exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
  where m.organization_id=p_org and m.user_id=p_actor and m.active and o.active
  and m.role in ('owner','admin','manager','supervisor')) then raise exception 'FORBIDDEN'; end if;
 select * into p from public.learning_development_plans where id=p_plan and organization_id=p_org for update;
 if not found or p.user_id=p_actor or p.revision<>p_expected or p.state not in ('accepted','commented') or
  not exists(select 1 from codezero_private.organization_access a where a.organization_id=p_org and a.viewer_id=p_actor and a.target_id=p.user_id)
 then raise exception 'FORBIDDEN_PLAN';end if;
 if p_due is null or p_due<=now() or p_due>now()+interval '366 days'
 or jsonb_typeof(p_goals) is distinct from 'array' or jsonb_array_length(p_goals) not between 1 and 3
 then raise exception 'INVALID_REVISION';end if;
 for g in select value from jsonb_array_elements(p_goals) loop
  if not (g->>'key'=any(array['communication','diagnosis','data','prioritization','documentation','deescalation','negotiation','planning','technical','collaboration']))
  or g->>'key'=any(keys) or (g->>'target') !~ '^[1-4]$' or (g->>'baseline') !~ '^[0-4]$'
  or not exists(select 1 from public.learning_activity_catalog c where c.content_key=g->>'activity'
   and c.active and c.kind='deliverable' and g->>'key'=any(c.competencies))
  then raise exception 'INVALID_GOAL';end if;
  keys:=array_append(keys,g->>'key');
 end loop;
 insert into public.suite_growth_amendments
 (organization_id,plan_id,user_id,proposed_by,expected_revision,goals,due_at)
 values(p_org,p_plan,p.user_id,p_actor,p_expected,p_goals,p_due)
 returning id into revision_id;
 return revision_id;
end $$;

create or replace function public.suite_respond_growth_amendment(
 p_actor uuid,p_amendment uuid,p_action text,p_comment text
) returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.suite_growth_amendments;p public.learning_development_plans;
begin
 if current_setting('role',true)<>'service_role'
 or not exists(select 1 from public.profiles where id=p_actor and status='active')
 or p_action not in ('accept','comment') or char_length(coalesce(p_comment,''))>2000
 or (p_action='comment' and char_length(trim(coalesce(p_comment,'')))<1)
 then raise exception 'FORBIDDEN';end if;
 select * into a from public.suite_growth_amendments where id=p_amendment for update;
 if not found or a.user_id<>p_actor or a.state<>'proposed'
 or not exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
  where m.organization_id=a.organization_id and m.user_id=p_actor and m.active and o.active)
 then raise exception 'FORBIDDEN_AMENDMENT';end if;
 select * into p from public.learning_development_plans where id=a.plan_id and organization_id=a.organization_id for update;
 if not found or p.user_id<>a.user_id or p.revision<>a.expected_revision or jsonb_array_length(p.history)>=49
 then raise exception 'PLAN_CONFLICT';end if;
 if p_action='accept' then
  update public.learning_development_plans set goals=a.goals,due_at=a.due_at,state='accepted',revision=revision+1,
   updated_at=now(),history=history||jsonb_build_array(jsonb_build_object(
   'action','revision_accepted','actor',p_actor,'amendment',a.id,'at',now(),
   'before_goals',p.goals,'before_due',p.due_at,'after_goals',a.goals,'after_due',a.due_at))
  where id=p.id;
 end if;
 update public.suite_growth_amendments set state=case when p_action='accept' then 'accepted' else 'commented' end,
 response_comment=coalesce(p_comment,''),responded_at=now() where id=a.id;
 return true;
end $$;
revoke all on function public.suite_propose_growth_amendment(uuid,uuid,uuid,jsonb,timestamptz,integer)
from public,anon,authenticated;
revoke all on function public.suite_respond_growth_amendment(uuid,uuid,text,text)
from public,anon,authenticated;
grant execute on function public.suite_propose_growth_amendment(uuid,uuid,uuid,jsonb,timestamptz,integer) to service_role;
grant execute on function public.suite_respond_growth_amendment(uuid,uuid,text,text) to service_role;

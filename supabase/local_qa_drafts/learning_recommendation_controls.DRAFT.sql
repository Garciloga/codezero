-- C1 · Durable recommendation controls (dismiss / snooze). DRAFT for local QA only:
-- not installed in any remote project. Identity is always auth.uid(); organizations
-- never get a read policy, so leaders cannot see which suggestions a person ignores.

create table public.learning_recommendation_controls (
 user_id uuid not null,
 organization_id uuid null,
 context_key uuid generated always as (coalesce(organization_id,'00000000-0000-0000-0000-000000000000'::uuid)) stored,
 activity_key text not null check (activity_key ~ '^[a-zA-Z0-9_:-]{1,120}$'),
 recommender_version text not null check (recommender_version ~ '^[a-z0-9-]{1,60}$'),
 state text not null check (state in ('dismissed','snoozed')),
 until timestamptz null,
 request_id uuid not null,
 updated_at timestamptz not null default now(),
 primary key (user_id, context_key, activity_key),
 unique (user_id, request_id),
 check ((state='snoozed') = (until is not null))
);
alter table public.learning_recommendation_controls enable row level security;
revoke all on public.learning_recommendation_controls from public, anon, authenticated;
grant select on public.learning_recommendation_controls to authenticated;

-- Own rows only, and only while the context is live (active profile; active membership
-- in an active organization). Losing the context hides rows instead of exposing them.
create function public.recommendation_context_live(p_org uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active')
  and (p_org is null or exists(
   select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
   where m.organization_id=p_org and m.user_id=(select auth.uid()) and m.active and o.active));
$$;
revoke all on function public.recommendation_context_live(uuid) from public, anon;
grant execute on function public.recommendation_context_live(uuid) to authenticated;

create policy recommendation_controls_own_read on public.learning_recommendation_controls
 for select to authenticated using (user_id=(select auth.uid()) and public.recommendation_context_live(organization_id));

-- Writes only through these functions (security invoker cannot write: definer, narrow).
create function public.set_recommendation_control(p_org uuid, p_activity text, p_version text, p_state text, p_until timestamptz, p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid := (select auth.uid()); previous public.learning_recommendation_controls%rowtype;
begin
 if me is null or not public.recommendation_context_live(p_org) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_request is null or p_state not in ('dismissed','snoozed')
  or (p_state='snoozed' and (p_until is null or p_until<=now() or p_until>now()+interval '90 days'))
  or (p_state='dismissed' and p_until is not null) then raise exception 'INVALID_CONTROL'; end if;
 -- Idempotency: the same request_id must carry the same payload.
 select * into previous from public.learning_recommendation_controls where user_id=me and request_id=p_request;
 if found then
  if previous.organization_id is distinct from p_org or previous.activity_key<>p_activity or previous.state<>p_state
   or previous.until is distinct from p_until or previous.recommender_version<>p_version then raise exception 'REQUEST_CONFLICT'; end if;
  return jsonb_build_object('applied',false,'state',previous.state,'until',previous.until);
 end if;
 insert into public.learning_recommendation_controls(user_id,organization_id,activity_key,recommender_version,state,until,request_id)
 values(me,p_org,p_activity,p_version,p_state,p_until,p_request)
 on conflict (user_id,context_key,activity_key) do update
  set state=excluded.state,until=excluded.until,request_id=excluded.request_id,recommender_version=excluded.recommender_version,updated_at=now();
 return jsonb_build_object('applied',true,'state',p_state,'until',p_until);
end;
$$;
create function public.clear_recommendation_control(p_org uuid, p_activity text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid := (select auth.uid()); removed int;
begin
 if me is null or not public.recommendation_context_live(p_org) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 delete from public.learning_recommendation_controls
  where user_id=me and context_key=coalesce(p_org,'00000000-0000-0000-0000-000000000000'::uuid) and activity_key=p_activity;
 get diagnostics removed = row_count;
 return jsonb_build_object('applied',removed>0);
end;
$$;
revoke all on function public.set_recommendation_control(uuid,text,text,text,timestamptz,uuid) from public, anon;
revoke all on function public.clear_recommendation_control(uuid,text) from public, anon;
grant execute on function public.set_recommendation_control(uuid,text,text,text,timestamptz,uuid) to authenticated;
grant execute on function public.clear_recommendation_control(uuid,text) to authenticated;

-- Nara phase 4: immutable proof that the authenticated editorial route
-- completed its draft-only SQL workflow. This is NOT proof that the invocation
-- originated from Vercel's scheduled infrastructure and NEVER authorizes
-- external publishing or a transfer of publisher authority.
create table if not exists nara.editorial_cron_success_receipts (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null default 'garciloga-marketing'
    check (workspace_id='garciloga-marketing'),
  owner_id uuid not null,
  week_start date not null,
  completed_at timestamptz not null default now(),
  idea_count integer not null check (idea_count between 1 and 3),
  draft_count integer not null check (draft_count between 1 and 3),
  source text not null default 'authenticated_editorial_route'
    check (source='authenticated_editorial_route'),
  provider_contacted boolean not null default false check (provider_contacted=false),
  scheduled_count integer not null default 0 check (scheduled_count=0),
  published_count integer not null default 0 check (published_count=0),
  unique(workspace_id,week_start),
  check(idea_count=draft_count)
);
create index if not exists nara_editorial_cron_receipts_recent_idx
  on nara.editorial_cron_success_receipts(workspace_id,completed_at desc);
alter table nara.editorial_cron_success_receipts enable row level security;
revoke all on nara.editorial_cron_success_receipts
  from public,anon,authenticated;
grant select,insert on nara.editorial_cron_success_receipts to service_role;
drop trigger if exists nara_editorial_cron_receipts_immutable
  on nara.editorial_cron_success_receipts;
create trigger nara_editorial_cron_receipts_immutable
before update or delete on nara.editorial_cron_success_receipts
for each row execute function nara.reject_record_mutation();

-- Server RPC: only the trusted service role may record a completed route.
-- Counts are validated against the real editorial ideas and draft jobs;
-- neither a fabricated integer nor a skipped materialization can create a receipt.
create or replace function public.nara_editorial_record_successful_cron(
 p_actor uuid,p_week_start date
) returns boolean
language plpgsql security invoker set search_path='' as $$
declare
 v_policy nara.marketing_autonomy_policy%rowtype;
 v_ideas integer;
 v_drafts integer;
 v_start date;
 v_inserted integer;
begin
 if p_actor is null or not exists(
   select 1 from public.profiles p
    where p.id=p_actor and p.role='owner' and p.status='active'
 ) then raise exception 'owner_required'; end if;
 v_start:=date_trunc('week',now() at time zone 'America/Mexico_City')::date;
 if p_week_start is null or p_week_start<>v_start+7
 then raise exception 'cron_week_invalid'; end if;

 select * into v_policy from nara.marketing_autonomy_policy p
 where p.workspace_id='garciloga-marketing' for share;
 if not found or v_policy.owner_id is distinct from p_actor or
   v_policy.enabled is not true or v_policy.paid_spend_allowed is not false
 then raise exception 'cron_delegation_not_enabled'; end if;

 select count(*) into v_ideas from nara.editorial_weekly_ideas i
  where i.workspace_id='garciloga-marketing'
    and i.week_start=p_week_start and i.owner_id=p_actor;
 if v_ideas not between 1 and 3
 then raise exception 'cron_week_ideas_incomplete'; end if;

 select count(*) into v_drafts from nara.editorial_weekly_ideas i
  where i.workspace_id='garciloga-marketing'
    and i.week_start=p_week_start and i.owner_id=p_actor
    and exists(
      select 1 from nara.publication_jobs j
      where j.editorial_idea_id=i.id
        and j.workspace_id='garciloga-marketing'
        and j.status='draft'
    );
 if v_drafts<>v_ideas
 then raise exception 'cron_week_drafts_incomplete'; end if;

 insert into nara.editorial_cron_success_receipts
   (owner_id,week_start,idea_count,draft_count)
 values(p_actor,p_week_start,v_ideas,v_drafts)
 on conflict (workspace_id,week_start) do nothing;
 get diagnostics v_inserted=row_count;
 return v_inserted=1;
end $$;
revoke all on function public.nara_editorial_record_successful_cron(uuid,date)
 from public,anon,authenticated;
grant execute on function public.nara_editorial_record_successful_cron(uuid,date)
 to service_role;

-- Owner-only read API consumed through the admin service role; no direct
-- access to internal tables or mutation permissions are exposed to clients.
create or replace function public.nara_editorial_owner_latest_cron_success(
 p_actor uuid
) returns table(
  week_start date,completed_at timestamptz,
  idea_count integer,draft_count integer,source text
)
language plpgsql security invoker set search_path='' as $$
begin
 if p_actor is null or not exists(
   select 1 from public.profiles p
    where p.id=p_actor and p.role='owner' and p.status='active'
 ) then raise exception 'owner_required'; end if;
 return query
 select r.week_start,r.completed_at,r.idea_count,r.draft_count,r.source
 from nara.editorial_cron_success_receipts r
 where r.workspace_id='garciloga-marketing' and r.owner_id=p_actor
 order by r.completed_at desc
 limit 1;
end $$;
revoke all on function public.nara_editorial_owner_latest_cron_success(uuid)
 from public,anon,authenticated;
grant execute on function public.nara_editorial_owner_latest_cron_success(uuid)
 to service_role;

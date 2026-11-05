-- Private, idempotent, automatically prepared weekly editorial concepts.
-- These are NOT scheduled posts; they cannot be claimed by any social worker.
create table if not exists nara.editorial_weekly_ideas (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null default 'garciloga-marketing'
    check (workspace_id='garciloga-marketing'),
  owner_id uuid not null,
  week_start date not null,
  slot integer not null check (slot between 1 and 3),
  topic text not null check (topic in ('decisions','teams','growth','talent')),
  provider text not null check (provider in ('buffer','metricool')),
  channel text not null check (channel in ('linkedin','facebook','instagram','tiktok')),
  account_id text not null check (length(account_id) between 3 and 120),
  account_identity text not null check (account_identity ~ '^[a-z0-9:_-]{3,120}$'),
  locale text not null check (locale in ('es','en')),
  content_text text not null check (length(trim(content_text)) between 30 and 5000),
  format text not null check (format in ('text','media_script')),
  status text not null default 'idea_only' check (status='idea_only'),
  created_at timestamptz not null default now(),
  constraint nara_editorial_identity_channel check (
    left(account_identity,length(channel)+1)=channel||':'
  ),
  constraint nara_editorial_weekly_unique unique (workspace_id,week_start,slot)
);
create index if not exists nara_editorial_recent_idx
  on nara.editorial_weekly_ideas (workspace_id,created_at desc);
alter table nara.editorial_weekly_ideas enable row level security;
revoke all on nara.editorial_weekly_ideas from public,anon,authenticated;
grant select,insert on nara.editorial_weekly_ideas to service_role;
drop trigger if exists nara_editorial_ideas_immutable on nara.editorial_weekly_ideas;
create trigger nara_editorial_ideas_immutable
  before update or delete on nara.editorial_weekly_ideas
  for each row execute function nara.reject_record_mutation();

create or replace function public.nara_editorial_prepare_week(
 p_actor uuid,p_week_start date,p_ideas jsonb
) returns integer
language plpgsql security invoker set search_path='' as $$
declare
 v_policy nara.marketing_autonomy_policy%rowtype;
 v_idea jsonb;
 v_number integer := 0;
 v_count integer := 0;
 v_channel text;
 v_provider text;
 v_locale text;
 v_topic text;
 v_format text;
 v_account_id text;
 v_identity text;
 v_content text;
 v_start date;
begin
 if p_actor is null or not exists(
   select 1 from public.profiles p where p.id=p_actor
     and p.role='owner' and p.status='active'
 ) then raise exception 'owner_required'; end if;
 if p_week_start is null or p_ideas is null or
    jsonb_typeof(p_ideas) is distinct from 'array' or
    jsonb_array_length(p_ideas) not between 1 and 3
 then raise exception 'editorial_plan_invalid'; end if;
 v_start:=date_trunc('week',now() at time zone 'America/Mexico_City')::date;
 if p_week_start not in (v_start,v_start+7)
 then raise exception 'editorial_week_invalid'; end if;
 select * into v_policy from nara.marketing_autonomy_policy p
  where p.workspace_id='garciloga-marketing' for share;
 if not found or v_policy.owner_id is distinct from p_actor or
    v_policy.enabled is not true or v_policy.paid_spend_allowed is not false
 then raise exception 'editorial_delegation_disabled'; end if;

 -- Serialize competing cron invocations, then never rewrite a generated week.
 perform pg_catalog.pg_advisory_xact_lock(73419,pg_catalog.hashtext(p_week_start::text));
 if exists(select 1 from nara.editorial_weekly_ideas x
   where x.workspace_id='garciloga-marketing' and x.week_start=p_week_start)
 then return 0; end if;
 for v_idea in select value from pg_catalog.jsonb_array_elements(p_ideas) loop
   v_number:=v_number+1;
   if jsonb_typeof(v_idea) is distinct from 'object'
   then raise exception 'invalid_editorial_idea'; end if;
   v_topic:=v_idea->>'topic';
   v_channel:=v_idea->>'channel';
   v_provider:=v_idea->>'provider';
   v_locale:=v_idea->>'locale';
   v_format:=v_idea->>'format';
   v_account_id:=v_idea->>'accountId';
   v_identity:=v_idea->>'accountIdentity';
   v_content:=v_idea->>'text';
   if v_topic is null or v_topic not in ('decisions','teams','growth','talent')
      or v_channel is null or v_channel not in ('linkedin','facebook','instagram','tiktok')
      or v_provider is null or v_provider not in ('buffer','metricool')
      or v_locale is null or v_locale not in ('es','en')
      or v_format is null or v_format not in ('text','media_script')
      or v_account_id is null or length(v_account_id) not between 3 and 120
      or v_identity is null or v_identity !~ '^[a-z0-9:_-]{3,120}$'
      or left(v_identity,length(v_channel)+1)<>v_channel||':'
      or v_content is null or length(trim(v_content)) not between 30 and 5000
      or not (v_channel=any(v_policy.allowed_channels))
   then raise exception 'invalid_editorial_idea'; end if;
   insert into nara.editorial_weekly_ideas(
     owner_id,week_start,slot,topic,provider,channel,
     account_id,account_identity,locale,content_text,format
   ) values (
     p_actor,p_week_start,v_number,v_topic,v_provider,v_channel,
     v_account_id,v_identity,v_locale,v_content,v_format
   );
   v_count:=v_count+1;
 end loop;
 return v_count;
end $$;
revoke all on function public.nara_editorial_prepare_week(uuid,date,jsonb)
 from public,anon,authenticated;
grant execute on function public.nara_editorial_prepare_week(uuid,date,jsonb)
 to service_role;

create or replace function public.nara_editorial_owner_week(
 p_actor uuid,p_week_start date
) returns table(
 slot integer,topic text,provider text,channel text,
 account_identity text,locale text,content_text text,format text,
 created_at timestamptz
)
language plpgsql security invoker set search_path='' as $$
begin
 if p_actor is null or not exists (
  select 1 from public.profiles p
   where p.id=p_actor and p.role='owner' and p.status='active'
 ) then raise exception 'owner_required'; end if;
 return query select x.slot,x.topic,x.provider,x.channel,
   x.account_identity,x.locale,x.content_text,x.format,x.created_at
 from nara.editorial_weekly_ideas x
 where x.workspace_id='garciloga-marketing'
   and x.owner_id=p_actor and x.week_start=p_week_start
 order by x.slot limit 3;
end $$;
revoke all on function public.nara_editorial_owner_week(uuid,date)
 from public,anon,authenticated;
grant execute on function public.nara_editorial_owner_week(uuid,date)
 to service_role;

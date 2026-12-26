-- Convert autonomous editorial ideas into INTERNAL DRAFTS only.
-- Does not schedule, approve, publish, or contact any social provider.
-- One idea -> at most one draft, in one transaction, owner scoped.
alter table nara.publication_jobs
  add column if not exists editorial_idea_id uuid
    references nara.editorial_weekly_ideas(id) on delete restrict;
create unique index if not exists nara_jobs_editorial_idea_once
  on nara.publication_jobs(editorial_idea_id) where editorial_idea_id is not null;

create or replace function public.nara_editorial_service_week(
  p_actor uuid,p_week_start date
) returns table (
  idea_id uuid,slot integer,topic text,
  provider text,channel text,account_id text,account_identity text,
  locale text,content_text text,format text
)
language plpgsql security invoker set search_path='' as $$
begin
  if p_actor is null or not exists (
    select 1 from public.profiles p where p.id=p_actor
      and p.role='owner' and p.status='active'
  ) then raise exception 'owner_required';end if;
  return query select i.id,i.slot,i.topic,i.provider,i.channel,i.account_id,
    i.account_identity,i.locale,i.content_text,i.format
    from nara.editorial_weekly_ideas i
    where i.workspace_id='garciloga-marketing'
      and i.owner_id=p_actor and i.week_start=p_week_start
    order by i.slot limit 3;
end $$;
revoke all on function public.nara_editorial_service_week(uuid,date)
  from public,anon,authenticated;
grant execute on function public.nara_editorial_service_week(uuid,date)
  to service_role;

create or replace function public.nara_editorial_materialize_drafts(
  p_actor uuid,p_week_start date,p_drafts jsonb
) returns integer
language plpgsql security invoker set search_path='' as $$
declare
  v_policy nara.marketing_autonomy_policy%rowtype;
  v_item jsonb;
  v_idea nara.editorial_weekly_ideas%rowtype;
  v_due timestamptz;
  v_hash text;
  v_job uuid;
  v_added integer:=0;
  v_seen integer:=0;
  v_seen_slots integer[]:=array[]::integer[];
  v_slot integer;
  v_found integer;
begin
  if p_actor is null or not exists(
    select 1 from public.profiles p where p.id=p_actor
      and p.role='owner' and p.status='active'
  ) then raise exception 'owner_required';end if;
  if p_week_start is null or
     p_week_start not in (
       date_trunc('week',now() at time zone 'America/Mexico_City')::date,
       (date_trunc('week',now() at time zone 'America/Mexico_City')::date+7)
     ) or
     p_drafts is null or jsonb_typeof(p_drafts) is distinct from 'array'
     or jsonb_array_length(p_drafts) not between 1 and 3
  then raise exception 'invalid_materialization_batch';end if;
  select * into v_policy from nara.marketing_autonomy_policy p
    where p.workspace_id='garciloga-marketing' for share;
  if not found or v_policy.owner_id is distinct from p_actor
    or v_policy.enabled is not true or v_policy.paid_spend_allowed is not false
  then raise exception 'autonomy_not_delegated';end if;

  perform pg_catalog.pg_advisory_xact_lock(73420,pg_catalog.hashtext(p_week_start::text));
  for v_item in select value from pg_catalog.jsonb_array_elements(p_drafts) loop
    if jsonb_typeof(v_item) is distinct from 'object'
       or jsonb_typeof(v_item->'slot') is distinct from 'number'
       or jsonb_typeof(v_item->'dueAt') is distinct from 'string'
       or jsonb_typeof(v_item->'contentHash') is distinct from 'string'
    then raise exception 'invalid_draft_item';end if;
    v_slot:=(v_item->>'slot')::integer;
    if v_slot not between 1 and 3 then raise exception 'invalid_draft_slot';end if;
    if v_slot=any(v_seen_slots) then raise exception 'duplicate_draft_slot';end if;
    v_seen_slots:=array_append(v_seen_slots,v_slot);
    v_seen:=v_seen+1;
    if v_seen>3 then raise exception 'draft_limit_exceeded';end if;

    select * into v_idea from nara.editorial_weekly_ideas i
    where i.workspace_id='garciloga-marketing'
      and i.owner_id=p_actor and i.week_start=p_week_start
      and i.slot=v_slot for share;
    if not found then raise exception 'missing_editorial_idea';end if;
    if not (v_idea.channel=any(v_policy.allowed_channels))
       or v_idea.format not in ('text','media_script')
       or v_idea.content_text is null
       or length(trim(v_idea.content_text)) not between 30 and 5000
    then raise exception 'idea_no_longer_authorized';end if;

    v_hash:=v_item->>'contentHash';
    if v_hash is null or v_hash !~ '^[a-f0-9]{64}$'
      then raise exception 'invalid_hash';end if;
    v_due:=(v_item->>'dueAt')::timestamptz;
    if v_due is null or v_due<now()+interval '1 hour'
       or v_due>now()+interval '30 days'
       or date_trunc('week',v_due at time zone 'America/Mexico_City')::date
         is distinct from p_week_start
      then raise exception 'invalid_draft_date';end if;
    -- If an idea was already materialized, leave it alone (even if revised).
    if exists(select 1 from nara.publication_jobs j
      where j.editorial_idea_id=v_idea.id) then continue;end if;

    insert into nara.publication_jobs(
      workspace_id,provider,channel,account_id,account_identity,
      content_hash,payload,due_at,status,editorial_idea_id
    ) values(
      'garciloga-marketing',v_idea.provider,v_idea.channel,
      v_idea.account_id,v_idea.account_identity,v_hash,
      pg_catalog.jsonb_build_object('text',v_idea.content_text,
        'locale',v_idea.locale,'media','[]'::jsonb),
      v_due,'draft',v_idea.id
    )
    on conflict(editorial_idea_id) where editorial_idea_id is not null do nothing
    returning id into v_job;
    if v_job is not null then
      v_added:=v_added+1;
      insert into nara.publication_audit_events(
        job_id,actor_id,event_type,old_status,new_status,revision,metadata
      ) values(v_job,null,'editorial_draft_materialized',null,'draft',1,
        pg_catalog.jsonb_build_object('idea_id',v_idea.id,
          'owner_delegation',v_policy.revision,
          'no_provider_contact',true,'zero_spend',true));
    end if;
    v_job:=null;
  end loop;
  return v_added;
end $$;
revoke all on function public.nara_editorial_materialize_drafts(uuid,date,jsonb)
  from public,anon,authenticated;
grant execute on function public.nara_editorial_materialize_drafts(uuid,date,jsonb)
  to service_role;

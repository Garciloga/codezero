begin;

create function codezero_private.service360_quality_criteria_valid(p_criteria jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p_criteria)='object' then not exists(
    select 1 from jsonb_each(p_criteria) as criterion(key,item)
    where key not in ('clarity','resolution','protocol') or case
      when jsonb_typeof(item)='object' then
        not (item ?& array['label','guidance']) or exists(
          select 1 from jsonb_each(item) field(name,value)
          where name not in ('label','guidance') or jsonb_typeof(value)<>'string'
            or length(value#>>'{}')>case when name='label' then 60 else 240 end
        )
      else true end
  ) else false end
$$;
revoke all on function codezero_private.service360_quality_criteria_valid(jsonb) from public,anon,authenticated,service_role;

alter table public.service360_quality_weights add column criteria jsonb not null default '{}'
  check (codezero_private.service360_quality_criteria_valid(criteria));
alter table public.service360_quality_reviews add column criteria jsonb not null default '{}'
  check (codezero_private.service360_quality_criteria_valid(criteria));

create function codezero_private.service360_save_quality_form(
  p_org uuid,p_expected integer,p_clarity integer,p_resolution integer,p_protocol integer,p_criteria jsonb
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  weights public.service360_quality_weights%rowtype;
  new_revision integer;
begin
  if not codezero_private.service360_can(p_org,'configure') then raise insufficient_privilege; end if;
  if p_expected is null or p_expected<1
    or p_clarity is null or p_clarity not between 1 and 98
    or p_resolution is null or p_resolution not between 1 and 98
    or p_protocol is null or p_protocol not between 1 and 98
    or p_clarity+p_resolution+p_protocol<>100
    or not codezero_private.service360_quality_criteria_valid(p_criteria)
  then return 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('service360:quality-weights:'||p_org,0));
  select * into weights from public.service360_quality_weights where organization_id=p_org;
  if (coalesce(weights.clarity_weight,40),coalesce(weights.resolution_weight,40),
      coalesce(weights.protocol_weight,20),coalesce(weights.criteria,'{}'))
    is not distinct from (p_clarity,p_resolution,p_protocol,p_criteria) then return 'saved'; end if;
  if coalesce(weights.revision,1)<>p_expected then return 'conflict'; end if;

  new_revision:=p_expected+1;
  insert into public.service360_quality_weights(organization_id,clarity_weight,resolution_weight,protocol_weight,revision,criteria)
    values(p_org,p_clarity,p_resolution,p_protocol,new_revision,p_criteria)
    on conflict (organization_id) do update set clarity_weight=excluded.clarity_weight,
      resolution_weight=excluded.resolution_weight,protocol_weight=excluded.protocol_weight,
      revision=excluded.revision,criteria=excluded.criteria;
  insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
    values(p_org,'service360_quality_weights',p_org::text,'UPDATE',auth.uid(),
      jsonb_build_object('weight_revision',new_revision,'clarity',p_clarity,'resolution',p_resolution,'protocol',p_protocol,
        'criteria_changed',coalesce(weights.criteria,'{}')<>p_criteria));
  return 'saved';
end
$$;

create function public.service360_save_quality_form(
  p_org uuid,p_expected integer,p_clarity integer,p_resolution integer,p_protocol integer,p_criteria jsonb
)
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_save_quality_form(p_org,p_expected,p_clarity,p_resolution,p_protocol,p_criteria)
$$;
revoke all on function codezero_private.service360_save_quality_form(uuid,integer,integer,integer,integer,jsonb),
  public.service360_save_quality_form(uuid,integer,integer,integer,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_save_quality_form(uuid,integer,integer,integer,integer,jsonb),
  public.service360_save_quality_form(uuid,integer,integer,integer,integer,jsonb) to authenticated;

create or replace function codezero_private.service360_set_quality_weights(
  p_org uuid,p_expected integer,p_clarity integer,p_resolution integer,p_protocol integer
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  criteria jsonb;
begin
  if not codezero_private.service360_can(p_org,'configure') then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended('service360:quality-weights:'||p_org,0));
  select weights.criteria into criteria from public.service360_quality_weights weights where organization_id=p_org;
  return codezero_private.service360_save_quality_form(
    p_org,p_expected,p_clarity,p_resolution,p_protocol,coalesce(criteria,'{}')
  );
end
$$;

create or replace function codezero_private.service360_record_weighted_review(
  p_org uuid, p_ticket uuid, p_revision integer, p_clarity integer, p_resolution integer, p_protocol integer, p_expected integer
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  target public.service360_tickets%rowtype;
  actor uuid := auth.uid();
  review_score integer;
  weights public.service360_quality_weights%rowtype;
begin
  if actor is null or not codezero_private.service360_can(p_org, 'supervise') then
    raise insufficient_privilege;
  end if;
  if p_revision is null or p_revision < 1
    or p_clarity is null or p_clarity not between 0 and 4
    or p_resolution is null or p_resolution not between 0 and 4
    or p_protocol is null or p_protocol not between 0 and 4 then
    raise invalid_parameter_value;
  end if;

  select * into target from public.service360_tickets
    where organization_id = p_org and id = p_ticket for update;
  if not found or target.status not in ('resolved', 'closed') or target.revision <> p_revision then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('service360:quality-weights:'||p_org,0));
  select * into weights from public.service360_quality_weights where organization_id=p_org;
  if p_expected is not null and p_expected<>coalesce(weights.revision,1) then return false; end if;

  insert into public.service360_quality_reviews
    (organization_id, ticket_id, rubric_version, ticket_revision, reviewer_id, clarity, resolution, protocol,
     clarity_weight,resolution_weight,protocol_weight,weight_revision,criteria)
  values (p_org,p_ticket,1,p_revision,actor,p_clarity,p_resolution,p_protocol,
    coalesce(weights.clarity_weight,40),coalesce(weights.resolution_weight,40),coalesce(weights.protocol_weight,20),
    coalesce(weights.revision,1),coalesce(weights.criteria,'{}'))
  on conflict (organization_id, ticket_id, rubric_version) do nothing returning score into review_score;
  if not found then return false; end if;

  insert into public.service360_audit (organization_id, entity, entity_id, ticket_id, action, actor_id, changes)
  values (p_org, 'service360_quality_reviews', p_ticket::text, p_ticket, 'INSERT', actor,
    jsonb_build_object('rubric_version', 1, 'ticket_revision', p_revision, 'score', review_score, 'weight_revision', coalesce(weights.revision,1)));
  return true;
end
$$;
commit;

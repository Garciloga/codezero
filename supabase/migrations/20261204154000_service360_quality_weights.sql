begin;

create table public.service360_quality_weights (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  clarity_weight integer not null check (clarity_weight between 1 and 98),
  resolution_weight integer not null check (resolution_weight between 1 and 98),
  protocol_weight integer not null check (protocol_weight between 1 and 98),
  revision integer not null check (revision>=2),
  check (clarity_weight+resolution_weight+protocol_weight=100)
);
alter table public.service360_quality_weights enable row level security;
revoke all on public.service360_quality_weights from public,anon,authenticated,service_role;
grant select on public.service360_quality_weights to authenticated;
create policy service360_quality_weights_read on public.service360_quality_weights for select to authenticated
  using (codezero_private.service360_can(organization_id,'supervise')
    or codezero_private.service360_can(organization_id,'configure'));

alter table public.service360_quality_reviews
  add column clarity_weight integer not null default 40,
  add column resolution_weight integer not null default 40,
  add column protocol_weight integer not null default 20,
  add column weight_revision integer not null default 1,
  add constraint service360_quality_review_weights_valid check (
    clarity_weight between 1 and 98 and resolution_weight between 1 and 98 and protocol_weight between 1 and 98
      and clarity_weight+resolution_weight+protocol_weight=100 and weight_revision>=1
  ),
  drop column score,
  add column score integer generated always as
    ((clarity_weight*clarity+resolution_weight*resolution+protocol_weight*protocol+2)/4) stored;

create function codezero_private.service360_set_quality_weights(
  p_org uuid,p_expected integer,p_clarity integer,p_resolution integer,p_protocol integer
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  weights public.service360_quality_weights%rowtype;
  weight_revision integer;
begin
  if not codezero_private.service360_can(p_org,'configure') then raise insufficient_privilege; end if;
  if p_expected is null or p_expected<1
    or p_clarity is null or p_clarity not between 1 and 98
    or p_resolution is null or p_resolution not between 1 and 98
    or p_protocol is null or p_protocol not between 1 and 98
    or p_clarity+p_resolution+p_protocol<>100 then return 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('service360:quality-weights:'||p_org,0));
  select * into weights from public.service360_quality_weights where organization_id=p_org;
  if (coalesce(weights.clarity_weight,40),coalesce(weights.resolution_weight,40),coalesce(weights.protocol_weight,20))
    is not distinct from (p_clarity,p_resolution,p_protocol) then return 'saved'; end if;
  if coalesce(weights.revision,1)<>p_expected then return 'conflict'; end if;
  weight_revision:=p_expected+1;
  insert into public.service360_quality_weights(organization_id,clarity_weight,resolution_weight,protocol_weight,revision)
    values(p_org,p_clarity,p_resolution,p_protocol,weight_revision)
    on conflict (organization_id) do update set clarity_weight=excluded.clarity_weight,
      resolution_weight=excluded.resolution_weight,protocol_weight=excluded.protocol_weight,revision=excluded.revision;
  insert into public.service360_audit(organization_id,entity,entity_id,action,actor_id,changes)
    values(p_org,'service360_quality_weights',p_org::text,'UPDATE',auth.uid(),
      jsonb_build_object('weight_revision',weight_revision,'clarity',p_clarity,'resolution',p_resolution,'protocol',p_protocol));
  return 'saved';
end
$$;

create function public.service360_set_quality_weights(
  p_org uuid,p_expected integer,p_clarity integer,p_resolution integer,p_protocol integer
)
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_set_quality_weights(p_org,p_expected,p_clarity,p_resolution,p_protocol)
$$;
revoke all on function codezero_private.service360_set_quality_weights(uuid,integer,integer,integer,integer),
  public.service360_set_quality_weights(uuid,integer,integer,integer,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_set_quality_weights(uuid,integer,integer,integer,integer),
  public.service360_set_quality_weights(uuid,integer,integer,integer,integer) to authenticated;

create function codezero_private.service360_record_weighted_review(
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
     clarity_weight,resolution_weight,protocol_weight,weight_revision)
  values (p_org,p_ticket,1,p_revision,actor,p_clarity,p_resolution,p_protocol,
    coalesce(weights.clarity_weight,40),coalesce(weights.resolution_weight,40),coalesce(weights.protocol_weight,20),
    coalesce(weights.revision,1))
  on conflict (organization_id, ticket_id, rubric_version) do nothing returning score into review_score;
  if not found then return false; end if;

  insert into public.service360_audit (organization_id, entity, entity_id, ticket_id, action, actor_id, changes)
  values (p_org, 'service360_quality_reviews', p_ticket::text, p_ticket, 'INSERT', actor,
    jsonb_build_object('rubric_version', 1, 'ticket_revision', p_revision, 'score', review_score, 'weight_revision', coalesce(weights.revision,1)));
  return true;
end
$$;
create or replace function codezero_private.service360_record_quality_review(
  p_org uuid,p_ticket uuid,p_revision integer,p_clarity integer,p_resolution integer,p_protocol integer
)
returns boolean language sql security definer set search_path = '' as $$
  select codezero_private.service360_record_weighted_review(p_org,p_ticket,p_revision,p_clarity,p_resolution,p_protocol,null)
$$;

create function public.service360_record_weighted_review(
  p_org uuid,p_ticket uuid,p_revision integer,p_clarity integer,p_resolution integer,p_protocol integer,p_expected integer
)
returns boolean language sql security invoker set search_path = '' as $$
  select codezero_private.service360_record_weighted_review(p_org,p_ticket,p_revision,p_clarity,p_resolution,p_protocol,p_expected)
$$;
revoke all on function codezero_private.service360_record_weighted_review(uuid,uuid,integer,integer,integer,integer,integer),
  public.service360_record_weighted_review(uuid,uuid,integer,integer,integer,integer,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_record_weighted_review(uuid,uuid,integer,integer,integer,integer,integer),
  public.service360_record_weighted_review(uuid,uuid,integer,integer,integer,integer,integer) to authenticated;

commit;

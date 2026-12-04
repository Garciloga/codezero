begin;

create table public.service360_quality_reviews (
  organization_id uuid not null,
  ticket_id uuid not null,
  rubric_version integer not null check (rubric_version = 1),
  ticket_revision integer not null check (ticket_revision > 0),
  reviewer_id uuid not null,
  reviewed_at timestamptz not null default clock_timestamp(),
  clarity integer not null check (clarity between 0 and 4),
  resolution integer not null check (resolution between 0 and 4),
  protocol integer not null check (protocol between 0 and 4),
  score integer generated always as (10 * clarity + 10 * resolution + 5 * protocol) stored,
  primary key (organization_id, ticket_id, rubric_version),
  foreign key (organization_id, ticket_id) references public.service360_tickets(organization_id, id)
);

alter table public.service360_quality_reviews enable row level security;
revoke all on public.service360_quality_reviews from public, anon, authenticated, service_role;
grant select on public.service360_quality_reviews to authenticated;
create policy service360_quality_review_read on public.service360_quality_reviews for select to authenticated
  using (codezero_private.service360_can(organization_id, 'supervise'));

create function codezero_private.service360_record_quality_review(
  p_org uuid, p_ticket uuid, p_revision integer, p_clarity integer, p_resolution integer, p_protocol integer
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  target public.service360_tickets%rowtype;
  actor uuid := auth.uid();
  review_score integer;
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

  insert into public.service360_quality_reviews
    (organization_id, ticket_id, rubric_version, ticket_revision, reviewer_id, clarity, resolution, protocol)
  values (p_org, p_ticket, 1, p_revision, actor, p_clarity, p_resolution, p_protocol)
  on conflict (organization_id, ticket_id, rubric_version) do nothing returning score into review_score;
  if not found then return false; end if;

  insert into public.service360_audit (organization_id, entity, entity_id, ticket_id, action, actor_id, changes)
  values (p_org, 'service360_quality_reviews', p_ticket::text, p_ticket, 'INSERT', actor,
    jsonb_build_object('rubric_version', 1, 'ticket_revision', p_revision, 'score', review_score));
  return true;
end
$$;
revoke all on function codezero_private.service360_record_quality_review(uuid,uuid,integer,integer,integer,integer)
  from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_record_quality_review(uuid,uuid,integer,integer,integer,integer)
  to authenticated;

create function public.service360_record_quality_review(
  p_org uuid, p_ticket uuid, p_revision integer, p_clarity integer, p_resolution integer, p_protocol integer
)
returns boolean language sql security invoker set search_path = '' as $$
  select codezero_private.service360_record_quality_review(p_org, p_ticket, p_revision, p_clarity, p_resolution, p_protocol)
$$;
revoke all on function public.service360_record_quality_review(uuid,uuid,integer,integer,integer,integer)
  from public, anon, authenticated, service_role;
grant execute on function public.service360_record_quality_review(uuid,uuid,integer,integer,integer,integer)
  to authenticated;

commit;

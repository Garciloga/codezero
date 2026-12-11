begin;
alter table public.service360_tickets add column category text
  check (category in ('incident','request','question','complaint'));
grant update (category) on public.service360_tickets to authenticated;
create index service360_ticket_category_idx on public.service360_tickets(organization_id,category,updated_at desc,id)
  where category is not null;

create or replace function codezero_private.service360_ticket_revision()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.assigned_to is distinct from old.assigned_to and not (new.assigned_to is null and pg_trigger_depth() > 1) then
    if not codezero_private.service360_can(new.organization_id, 'supervise')
      or (new.assigned_to is not null and not codezero_private.service360_assignment_target(new.organization_id, new.assigned_to))
    then
      raise exception using errcode = '42501', message = 'SERVICE360_ASSIGNMENT_FORBIDDEN';
    end if;
  end if;
  if (new.status, new.priority, new.assigned_to, new.last_inbound_at, new.department_id, new.routing_language, new.category)
    is not distinct from (old.status, old.priority, old.assigned_to, old.last_inbound_at, old.department_id, old.routing_language, old.category) then
    return null;
  end if;
  new.revision := old.revision + 1;
  new.updated_at := clock_timestamp();
  if new.status in ('open','pending') then
    new.resolved_at := null;
  elsif old.resolved_at is null then
    new.resolved_at := new.updated_at;
  end if;
  return new;
end
$$;

create or replace function codezero_private.service360_record_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  previous_row jsonb := coalesce(to_jsonb(old), '{}'::jsonb);
  current_row jsonb := coalesce(to_jsonb(new), '{}'::jsonb);
  subject_row jsonb := previous_row || current_row;
  fields text[];
  safe_changes jsonb;
begin
  if tg_table_schema <> 'public' then raise exception 'SERVICE360_AUDIT_SOURCE'; end if;
  case tg_table_name
    when 'service360_staff' then fields := array['role'];
    when 'service360_brands' then fields := array[]::text[];
    when 'service360_business_units' then fields := array[]::text[];
    when 'service360_departments' then fields := array['business_unit_id'];
    when 'service360_sla_rules' then fields := array['resolution_minutes'];
    when 'service360_tickets' then fields := array['category','status','priority','brand_id','department_id','assigned_to','revision','resolution_due_at','resolved_at'];
    when 'service360_notes' then fields := array[]::text[];
    else raise exception 'SERVICE360_AUDIT_SOURCE';
  end case;
  select coalesce(jsonb_object_agg(k, jsonb_build_object('before',previous_row->k,'after',current_row->k)), '{}'::jsonb)
    into safe_changes from unnest(fields) as f(k)
    where previous_row->k is distinct from current_row->k;
  insert into public.service360_audit (organization_id, entity, entity_id, ticket_id, action, actor_id, changes)
    values ((subject_row->>'organization_id')::uuid, tg_table_name,
      coalesce(subject_row->>'id', subject_row->>'user_id', subject_row->>'priority'),
      (case when tg_table_name = 'service360_tickets' then subject_row->>'id' else subject_row->>'ticket_id' end)::uuid,
      tg_op, (select auth.uid()), safe_changes);
  return null;
end
$$;

commit;

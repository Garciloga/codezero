begin;

-- Optional per-organization retention for inbound attachments. Without a row, files are kept.
create table public.service360_attachment_retention (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  retention_days integer not null check (retention_days between 30 and 3650),
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid
);
alter table public.service360_attachment_retention enable row level security;
revoke all on public.service360_attachment_retention from public, anon, authenticated, service_role;
grant select on public.service360_attachment_retention to authenticated;
create policy service360_attachment_retention_read on public.service360_attachment_retention
  for select to authenticated using (codezero_private.service360_can(organization_id, 'configure'));

create function codezero_private.service360_set_attachment_retention(p_org uuid, p_days integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  previous integer;
begin
  if not codezero_private.service360_can(p_org, 'configure') then
    raise exception using errcode = '42501', message = 'SERVICE360_RETENTION_FORBIDDEN';
  end if;
  if p_days is not null and p_days not between 30 and 3650 then return 'invalid'; end if;
  select r.retention_days into previous from public.service360_attachment_retention r
    where r.organization_id = p_org for update;
  if previous is not distinct from p_days then return 'unchanged'; end if;
  if p_days is null then
    delete from public.service360_attachment_retention where organization_id = p_org;
  else
    insert into public.service360_attachment_retention (organization_id, retention_days, updated_by)
      values (p_org, p_days, auth.uid())
      on conflict (organization_id) do update
      set retention_days = excluded.retention_days, updated_at = clock_timestamp(), updated_by = excluded.updated_by;
  end if;
  insert into public.service360_audit (organization_id, entity, entity_id, action, actor_id, changes)
    values (p_org, 'service360_attachment_retention', p_org::text, 'UPDATE', auth.uid(),
      jsonb_build_object('before', previous, 'after', p_days));
  return 'saved';
end
$$;

-- Deletes expired files for one organization (or all, for the scheduler) and audits a count per organization.
create function codezero_private.service360_purge_attachments(p_org uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  policy record;
  removed integer;
  total integer := 0;
begin
  for policy in select r.organization_id, r.retention_days from public.service360_attachment_retention r
    where p_org is null or r.organization_id = p_org
  loop
    delete from codezero_private.service360_inbound_attachments a
      where a.organization_id = policy.organization_id
        and a.created_at < clock_timestamp() - make_interval(days => policy.retention_days);
    get diagnostics removed = row_count;
    if removed > 0 then
      insert into public.service360_audit (organization_id, entity, entity_id, action, actor_id, changes)
        values (policy.organization_id, 'service360_inbound_attachments', policy.organization_id::text, 'DELETE', null,
          jsonb_build_object('expired', removed, 'retention_days', policy.retention_days));
      total := total + removed;
    end if;
  end loop;
  return total;
end
$$;

create function codezero_private.service360_purge_attachments_now(p_org uuid)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if not codezero_private.service360_can(p_org, 'configure') then
    raise exception using errcode = '42501', message = 'SERVICE360_RETENTION_FORBIDDEN';
  end if;
  return codezero_private.service360_purge_attachments(p_org);
end
$$;

create function public.service360_set_attachment_retention(p_org uuid, p_days integer)
returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_set_attachment_retention($1, $2)
$$;
create function public.service360_purge_attachments_now(p_org uuid)
returns integer language sql security invoker set search_path = '' as $$
  select codezero_private.service360_purge_attachments_now($1)
$$;

revoke all on function codezero_private.service360_set_attachment_retention(uuid, integer),
  public.service360_set_attachment_retention(uuid, integer),
  codezero_private.service360_purge_attachments(uuid),
  codezero_private.service360_purge_attachments_now(uuid),
  public.service360_purge_attachments_now(uuid) from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_set_attachment_retention(uuid, integer),
  public.service360_set_attachment_retention(uuid, integer),
  codezero_private.service360_purge_attachments_now(uuid),
  public.service360_purge_attachments_now(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('garciloga-service360-attachment-retention', '17 3 * * *',
      'select codezero_private.service360_purge_attachments();');
  end if;
end
$$;

commit;

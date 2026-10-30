-- Garciloga Evolution · Frente 5 · approved templates per organization (Scenario Studio).
-- An organization promotes one of ITS OWN published editorial versions (already human-reviewed with
-- privacy review, see detroid_editorial_versions check) to a reusable template for that organization.
-- The editor (lib/detroid/enterprise/editor.ts) already rejects templates whose scope is another
-- organization; RLS below limits reads to people with laboratory edit permission in that organization.
create table public.prisma_organization_templates (
 template_id text not null check(template_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 version integer not null check(version>=1),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 source_scenario_id text not null, source_version integer not null,
 scenario jsonb not null check(jsonb_typeof(scenario)='object'),
 approved_by uuid not null, approved_at timestamptz not null default now(),
 active boolean not null default true, retired_at timestamptz, retired_by uuid,
 primary key(template_id,version),
 unique(organization_id,source_scenario_id,source_version)
);
alter table public.prisma_organization_templates enable row level security;
revoke all on public.prisma_organization_templates from public,anon,authenticated;
grant select on public.prisma_organization_templates to authenticated;
grant all on public.prisma_organization_templates to service_role;
create policy org_template_read on public.prisma_organization_templates for select to authenticated
 using(codezero_private.lab_may(organization_id,null,'edit'));

-- Same rule as codezero_private.lab_may_actor(...,'publish'), inlined because service_role cannot execute it.
create function public.prisma_template_may_publish(p_actor uuid,p_org uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.profiles p join public.organization_memberships m on m.user_id=p.id and m.organization_id=p_org and m.active
  join public.organizations o on o.id=p_org and o.active
  where p.id=p_actor and p.status='active' and (m.role in ('owner','admin') or exists(select 1 from codezero_private.laboratory_grants g
   where g.organization_id=p_org and g.user_id=p.id and g.active and g.permission='publish' and g.team_id is null)))
$$;

create function public.promote_prisma_template(p_actor uuid,p_org uuid,p_scenario text,p_version integer) returns text language plpgsql security invoker set search_path='' as $$
declare agg public.detroid_editorial_scenarios; v jsonb; tid text; next_version integer;
begin
 if not public.prisma_template_may_publish(p_actor,p_org) then raise exception 'FORBIDDEN';end if;
 select * into agg from public.detroid_editorial_scenarios where organization_id=p_org and scenario_id=p_scenario;
 -- Organization-wide scenarios only: a team-scoped scenario cannot become an organization template.
 if not found or agg.team_id is not null then raise exception 'NOT_FOUND';end if;
 if not exists(select 1 from public.detroid_editorial_versions ev where ev.organization_id=p_org and ev.scenario_id=p_scenario and ev.version=p_version
   and ev.state='published' and ev.decision='approve' and ev.privacy_reviewed is true) then raise exception 'NOT_PUBLISHED';end if;
 select x into v from jsonb_array_elements(agg.aggregate->'versions') x where (x->>'version')::integer=p_version;
 if v is null or jsonb_typeof(v->'content'->'scenario')<>'object' then raise exception 'NOT_FOUND';end if;
 tid:='org-'||left(replace(p_org::text,'-',''),12)||'-'||left(p_scenario,80);
 select coalesce(max(version),0)+1 into next_version from public.prisma_organization_templates where template_id=tid;
 begin
  insert into public.prisma_organization_templates(template_id,version,organization_id,source_scenario_id,source_version,scenario,approved_by)
  values(tid,next_version,p_org,p_scenario,p_version,v->'content'->'scenario',p_actor);
 exception when unique_violation then raise exception 'ALREADY_PROMOTED';end;
 return tid||':'||next_version;
end $$;

create function public.retire_prisma_template(p_actor uuid,p_template text,p_version integer) returns boolean language plpgsql security invoker set search_path='' as $$
declare t public.prisma_organization_templates;
begin
 select * into t from public.prisma_organization_templates where template_id=p_template and version=p_version for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if not public.prisma_template_may_publish(p_actor,t.organization_id) then raise exception 'FORBIDDEN';end if;
 update public.prisma_organization_templates set active=false,retired_at=coalesce(retired_at,now()),retired_by=coalesce(retired_by,p_actor) where template_id=p_template and version=p_version;
 return true;
end $$;

revoke all on function public.prisma_template_may_publish(uuid,uuid),public.promote_prisma_template(uuid,uuid,text,integer),public.retire_prisma_template(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.prisma_template_may_publish(uuid,uuid),public.promote_prisma_template(uuid,uuid,text,integer),public.retire_prisma_template(uuid,text,integer) to service_role;

begin;

create table public.service360_portal_articles (
  organization_id uuid not null references public.organizations(id),
  id uuid not null default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  published boolean not null default false,
  revision integer not null default 1 check (revision > 0),
  primary key (organization_id, id)
);
alter table public.service360_portal_articles enable row level security;
revoke all on public.service360_portal_articles from public, anon, authenticated, service_role;
grant select on public.service360_portal_articles to authenticated;
create policy service360_portal_article_admin_read on public.service360_portal_articles for select to authenticated
  using (codezero_private.service360_can(organization_id, 'configure'));

create function codezero_private.service360_portal_scope()
returns table (organization_id uuid, customer_id uuid)
language sql stable security invoker set search_path = '' as $$
  select a.organization_id, a.customer_id
  from codezero_private.service360_portal_access a
  join auth.users u on u.id = a.user_id and u.email_confirmed_at is not null
  join public.service360_customers c on (c.organization_id, c.id) = (a.organization_id, a.customer_id)
    and c.email = lower(u.email)
  join public.organizations o on o.id = a.organization_id and o.active
  where a.user_id = auth.uid() and exists (
    select 1 from public.organization_module_entitlements e
    where e.organization_id = a.organization_id and e.entitlement_key = 'service_360'
      and e.active and e.valid_until > statement_timestamp()
  ) and not exists (
    select 1 from public.platform_internal_organizations i
    where i.organization_id = a.organization_id and i.internal_key = 'garciloga_platform'
  )
$$;
revoke all on function codezero_private.service360_portal_scope() from public, anon, authenticated, service_role;

create or replace function codezero_private.service360_portal_cases()
returns table (ticket_id uuid, organization_name text, status text, created_at timestamptz, brand_name text)
language sql stable security definer set search_path = '' as $$
  select t.id, o.name, t.status, t.created_at, b.name
  from codezero_private.service360_portal_scope() a
  join public.organizations o on o.id = a.organization_id
  join public.service360_customer_tickets x on (x.organization_id, x.customer_id) = (a.organization_id, a.customer_id)
  join public.service360_tickets t on (t.organization_id, t.id) = (x.organization_id, x.ticket_id)
  left join public.service360_brands b on (b.organization_id, b.id) = (t.organization_id, t.brand_id)
  order by t.created_at desc, t.organization_id, t.id
  limit 50
$$;

create function codezero_private.service360_list_portal_articles()
returns table (article_id uuid, organization_name text, title text, body text)
language sql stable security definer set search_path = '' as $$
  select a.id, o.name, a.title, a.body
  from public.service360_portal_articles a
  join public.organizations o on o.id = a.organization_id
  where a.published and exists (
    select 1 from codezero_private.service360_portal_scope() s where s.organization_id = a.organization_id
  )
  order by o.name, a.title, a.organization_id, a.id
  limit 50
$$;

create function codezero_private.service360_save_portal_article(
  p_org uuid, p_article uuid, p_revision integer, p_title text, p_body text, p_published boolean
) returns text language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
begin
  if not codezero_private.service360_can(p_org, 'configure') then raise insufficient_privilege; end if;
  if p_title is null or char_length(btrim(p_title)) not between 1 and 160
    or p_body is null or char_length(btrim(p_body)) not between 1 and 4000 or p_published is null then
    return 'invalid';
  end if;
  if p_article is null then
    perform pg_advisory_xact_lock(hashtextextended('service360:portal-articles:' || p_org, 0));
    if (select count(*) from public.service360_portal_articles where organization_id = p_org) >= 50 then
      return 'invalid';
    end if;
    insert into public.service360_portal_articles (organization_id, title, body, published)
      values (p_org, btrim(p_title), btrim(p_body), p_published) returning id into saved;
  else
    update public.service360_portal_articles
      set title = btrim(p_title), body = btrim(p_body), published = p_published, revision = revision + 1
      where (organization_id, id, revision) = (p_org, p_article, p_revision) returning id into saved;
  end if;
  if saved is null then return 'conflict'; end if;
  insert into public.service360_audit (organization_id, entity, entity_id, action, actor_id, changes)
    values (p_org, 'service360_portal_articles', saved::text,
      case when p_article is null then 'INSERT' else 'UPDATE' end, auth.uid(), jsonb_build_object('published', p_published));
  return 'saved';
end
$$;

create function public.service360_list_portal_articles()
returns table (article_id uuid, organization_name text, title text, body text)
language sql stable security invoker set search_path = '' as $$
  select * from codezero_private.service360_list_portal_articles()
$$;

create function public.service360_save_portal_article(
  p_org uuid, p_article uuid, p_revision integer, p_title text, p_body text, p_published boolean
) returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_save_portal_article(p_org, p_article, p_revision, p_title, p_body, p_published)
$$;

revoke all on function codezero_private.service360_list_portal_articles(), public.service360_list_portal_articles(),
  codezero_private.service360_save_portal_article(uuid,uuid,integer,text,text,boolean),
  public.service360_save_portal_article(uuid,uuid,integer,text,text,boolean) from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_list_portal_articles(), public.service360_list_portal_articles(),
  codezero_private.service360_save_portal_article(uuid,uuid,integer,text,text,boolean),
  public.service360_save_portal_article(uuid,uuid,integer,text,text,boolean) to authenticated;

commit;

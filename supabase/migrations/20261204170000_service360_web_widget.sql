begin;

-- Embeddable chat widget appearance per web chat channel. Writes go through an
-- audited RPC restricted to the 'configure' permission; staff read their own
-- organization through RLS. The public launcher only receives the appearance.
-- Rollback: drop function public.service360_save_widget(uuid,uuid,text,text,text,text,boolean);
--   restore public.service360_web from 20261204130059; drop function
--   codezero_private.service360_describe_web_widget(uuid); drop table public.service360_web_widgets;
create table public.service360_web_widgets (
  organization_id uuid not null,
  channel_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  color text not null default '#4f46e5' check (color ~ '^#[0-9a-f]{6}$'),
  position text not null default 'bottom-right' check (position in ('bottom-right','bottom-left')),
  welcome text not null default '' check (char_length(welcome) <= 280),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (organization_id, channel_id),
  foreign key (organization_id, channel_id) references public.service360_external_channels(organization_id, id) on delete cascade
);
alter table public.service360_web_widgets enable row level security;
revoke all on public.service360_web_widgets from public, anon, authenticated;
grant select on public.service360_web_widgets to authenticated;
create policy service360_widget_read on public.service360_web_widgets for select to authenticated
  using (codezero_private.service360_can(organization_id, 'configure'));

create function codezero_private.service360_save_widget(
  p_org uuid, p_channel uuid, p_title text, p_color text, p_position text, p_welcome text, p_enabled boolean
) returns text language plpgsql security definer set search_path = '' as $$
declare
  previous public.service360_web_widgets;
  next_row public.service360_web_widgets;
begin
  if not codezero_private.service360_can(p_org, 'configure') then return 'forbidden'; end if;
  if p_title is null or char_length(btrim(p_title)) not between 1 and 60 or p_color is null or p_color !~ '^#[0-9a-f]{6}$'
     or p_position is null or p_position not in ('bottom-right','bottom-left') or char_length(coalesce(p_welcome,'')) > 280
     or p_enabled is null then
    return 'invalid';
  end if;
  if not exists (select 1 from public.service360_external_channels c
      where c.organization_id = p_org and c.id = p_channel and c.web_kind = 'chat') then
    return 'invalid';
  end if;
  select * into previous from public.service360_web_widgets w where (w.organization_id, w.channel_id) = (p_org, p_channel) for update;
  insert into public.service360_web_widgets as w (organization_id, channel_id, title, color, position, welcome, enabled, updated_at, updated_by)
    values (p_org, p_channel, btrim(p_title), p_color, p_position, coalesce(p_welcome,''), p_enabled, now(), auth.uid())
    on conflict (organization_id, channel_id) do update set title = excluded.title, color = excluded.color,
      position = excluded.position, welcome = excluded.welcome, enabled = excluded.enabled, updated_at = now(), updated_by = auth.uid()
    returning * into next_row;
  insert into public.service360_audit(organization_id, entity, entity_id, action, actor_id, changes)
    values (p_org, 'service360_web_widgets', p_channel::text, case when previous.channel_id is null then 'INSERT' else 'UPDATE' end, auth.uid(),
      jsonb_build_object('enabled', next_row.enabled, 'position', next_row.position, 'color', next_row.color));
  return 'saved';
end
$$;
revoke all on function codezero_private.service360_save_widget(uuid,uuid,text,text,text,text,boolean) from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_save_widget(uuid,uuid,text,text,text,text,boolean) to authenticated;

create function public.service360_save_widget(
  p_org uuid, p_channel uuid, p_title text, p_color text, p_position text, p_welcome text, p_enabled boolean
) returns text language sql security invoker set search_path = '' as $$
  select codezero_private.service360_save_widget(p_org, p_channel, p_title, p_color, p_position, p_welcome, p_enabled)
$$;
revoke all on function public.service360_save_widget(uuid,uuid,text,text,text,text,boolean) from public, anon, authenticated;
grant execute on function public.service360_save_widget(uuid,uuid,text,text,text,text,boolean) to authenticated;

-- Public description adds only the widget appearance of an active, enabled chat channel.
create function codezero_private.service360_describe_web_widget(p_channel uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  description jsonb := codezero_private.service360_describe_web_brand(p_channel);
  widget public.service360_web_widgets;
begin
  if description->>'status' <> 'available' then return description; end if;
  select w.* into widget from public.service360_web_widgets w join public.service360_external_channels c
    on (c.organization_id, c.id) = (w.organization_id, w.channel_id)
    where w.channel_id = p_channel and w.enabled and c.active and c.web_kind = 'chat';
  if widget.channel_id is null then return description; end if;
  return description || jsonb_build_object('widget', jsonb_build_object(
    'title', widget.title, 'color', widget.color, 'position', widget.position, 'welcome', widget.welcome));
end
$$;
revoke all on function codezero_private.service360_describe_web_widget(uuid) from public, anon, authenticated, service_role;
grant execute on function codezero_private.service360_describe_web_widget(uuid) to service_role;

create or replace function public.service360_web(p_channel uuid,p_action text,p_thread text,p_request uuid,p_subject text,p_body text)
returns jsonb language sql security invoker set search_path = '' as $$
  select case when p_action='describe' then codezero_private.service360_describe_web_widget(p_channel)
    else codezero_private.service360_web(p_channel,p_action,p_thread,p_request,p_subject,p_body) end
$$;

commit;

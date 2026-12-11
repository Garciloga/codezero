begin;

alter table public.service360_brands add column web_theme text not null default 'emerald'
  check (web_theme in ('emerald','ocean','plum'));
grant update (web_theme) on public.service360_brands to authenticated;

create function codezero_private.service360_describe_web_brand(p_channel uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  description jsonb := codezero_private.service360_web(p_channel,'describe',null,null,null,null);
  appearance text;
begin
  if description->>'status' = 'available' then
    select b.web_theme into appearance
    from public.service360_external_channels c join public.service360_brands b
      on (b.organization_id,b.id)=(c.organization_id,c.brand_id)
    where c.id=p_channel and c.active and c.web_kind is not null;
    return description || jsonb_build_object('theme',coalesce(appearance,'emerald'));
  end if;
  return description;
end
$$;

revoke all on function codezero_private.service360_describe_web_brand(uuid) from public,anon,authenticated,service_role;
grant execute on function codezero_private.service360_describe_web_brand(uuid) to service_role;

create or replace function public.service360_web(p_channel uuid,p_action text,p_thread text,p_request uuid,p_subject text,p_body text)
returns jsonb language sql security invoker set search_path = '' as $$
  select case when p_action='describe' then codezero_private.service360_describe_web_brand(p_channel)
    else codezero_private.service360_web(p_channel,p_action,p_thread,p_request,p_subject,p_body) end
$$;

commit;

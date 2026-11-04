-- Desempeño 360°: liberación operativa sin cobro nuevo.
-- Módulo incluido para todos los espacios empresariales actuales y futuros.
-- Se preservan las asignaciones previas y los bloqueos explícitos. RLS y RPC existentes siguen intactos.
-- seat_limit=0 en org_module_access significa todos los miembros activos; nunca acceso anónimo.
do $guard$
begin
 if not exists(select 1 from public.commercial_modules where key='performance_reviews')
 then raise exception 'PERFORMANCE_CATALOG_NOT_INSTALLED'; end if;
end $guard$;

update public.commercial_modules
   set active=true
 where key='performance_reviews';

insert into public.organization_module_entitlements(
  organization_id,entitlement_key,seat_limit,valid_until,active,sources
)
select o.id,'performance_reviews',0,'infinity'::timestamptz,true,
       array['launch_included_unbilled_20261104']::text[]
from public.organizations o
on conflict (organization_id,entitlement_key) do nothing;

create or replace function codezero_private.grant_performance_launch_to_new_org()
returns trigger
language plpgsql security definer set search_path = ''
as $body$
begin
  insert into public.organization_module_entitlements(
    organization_id,entitlement_key,seat_limit,valid_until,active,sources
  ) values (
    new.id,'performance_reviews',0,'infinity'::timestamptz,true,
    array['launch_included_unbilled_20261104']::text[]
  )
  on conflict (organization_id,entitlement_key) do nothing;
  return new;
end;
$body$;

revoke all on function codezero_private.grant_performance_launch_to_new_org()
  from public,anon,authenticated;

drop trigger if exists grant_performance_launch_entitlement on public.organizations;
create trigger grant_performance_launch_entitlement
after insert on public.organizations
for each row execute function codezero_private.grant_performance_launch_to_new_org();

comment on function codezero_private.grant_performance_launch_to_new_org()
is 'Automatic no-charge inclusion of Desempeño 360° for new enterprise organizations. RLS, membership and account security still apply. No Stripe subscription or seat charges are created.';

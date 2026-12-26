-- Nara Sales: owner-only, reversible archive of outbound research accounts.
-- Never mutate crm_accounts.stage, contacts, or prospect activities.
begin;
create table if not exists public.crm_outbound_account_archives (
 account_id uuid primary key references public.crm_accounts(id) on delete cascade,
 archived_by uuid not null references public.profiles(id),
 archived_at timestamptz not null default now()
);
alter table public.crm_outbound_account_archives enable row level security;
revoke all on public.crm_outbound_account_archives from public,anon,authenticated;
grant all on public.crm_outbound_account_archives to service_role;

create or replace function public.crm_outbound_set_archived(p_actor uuid,p_account uuid,p_archived boolean)
returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if not codezero_private.is_platform_staff(p_actor) or not exists (
  select 1 from public.profiles p where p.id=p_actor and p.role='owner' and p.status='active'
 ) then raise exception 'FORBIDDEN';end if;
 if p_archived is null then raise exception 'INVALID_ARCHIVE_ACTION';end if;
 if not exists(select 1 from public.crm_accounts a where a.id=p_account and a.source='outbound') then return false;end if;
 if p_archived then
  insert into public.crm_outbound_account_archives(account_id,archived_by,archived_at)
   values(p_account,p_actor,now())
   on conflict(account_id) do update set archived_by=excluded.archived_by,archived_at=excluded.archived_at;
 else
  delete from public.crm_outbound_account_archives where account_id=p_account;
 end if;
 insert into public.crm_activities(account_id,actor_id,kind,body,metadata)
  values(p_account,p_actor,'note',
   case when p_archived then 'Empresa archivada en Nara Sales, sin afectar el embudo de Harkat'
   else 'Empresa restaurada al listado activo de Nara Sales' end,
   jsonb_build_object('source','nara_sales_manual_archive','action',case when p_archived then 'archive' else 'restore' end));
 return true;
end $$;
revoke all on function public.crm_outbound_set_archived(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.crm_outbound_set_archived(uuid,uuid,boolean) to service_role;
commit;

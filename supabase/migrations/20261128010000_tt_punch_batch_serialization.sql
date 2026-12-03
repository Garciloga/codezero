-- Enterprise 860 · bloque 9: todas las marcas de una persona se procesan en serie.
-- Dos dispositivos (o dos pestañas) que envían marcas a la vez ya no validan contra
-- el mismo estado viejo: el segundo lote espera a que termine el primero.
create table public.tt_punch_batch_locks(
 organization_id uuid not null,
 employee_id uuid not null,
 lease uuid not null,
 locked_until timestamptz not null,
 primary key(organization_id,employee_id),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id) on delete cascade
);
alter table public.tt_punch_batch_locks enable row level security;
revoke all on public.tt_punch_batch_locks from anon,authenticated;

-- Toma el turno de la persona por p_seconds (5–60). Un turno vencido se puede retomar:
-- si un servidor cae a la mitad, la persona no queda bloqueada.
create function public.tt_acquire_punch_lock(p_org uuid,p_employee uuid,p_lease uuid,p_seconds integer default 30)
returns boolean language plpgsql security invoker set search_path='' as $$
declare v_got uuid;
begin
 if p_lease is null or p_seconds not between 5 and 60 then raise exception 'INVALID_LEASE';end if;
 insert into public.tt_punch_batch_locks as l(organization_id,employee_id,lease,locked_until)
 values(p_org,p_employee,p_lease,now()+make_interval(secs=>p_seconds))
 on conflict(organization_id,employee_id) do update set lease=excluded.lease,locked_until=excluded.locked_until
  where l.locked_until<now() or l.lease=excluded.lease
 returning lease into v_got;
 return v_got is not distinct from p_lease;
end $$;

-- Solo quien tiene el turno lo libera.
create function public.tt_release_punch_lock(p_org uuid,p_employee uuid,p_lease uuid)
returns void language sql security invoker set search_path='' as $$
 delete from public.tt_punch_batch_locks where organization_id=p_org and employee_id=p_employee and lease=p_lease;
$$;

revoke all on function public.tt_acquire_punch_lock(uuid,uuid,uuid,integer) from public,anon,authenticated;
revoke all on function public.tt_release_punch_lock(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.tt_acquire_punch_lock(uuid,uuid,uuid,integer) to service_role;
grant execute on function public.tt_release_punch_lock(uuid,uuid,uuid) to service_role;
grant select,insert,update,delete on public.tt_punch_batch_locks to service_role;

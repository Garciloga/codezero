-- Rotación de personal desde el expediente laboral (hr_employee_contracts). Solo lectura.
-- Periodo [p_from, p_to): plantilla inicial = contratos vigentes al iniciar p_from; plantilla final =
-- contratos iniciados antes de p_to y vigentes ese día. Alta = started_on en el periodo (reingreso si la persona tuvo un
-- contrato anterior en la empresa); baja = ended_on en el periodo. Los borradores no cuentan.
-- Con esas definiciones inicial + altas + reingresos - bajas = final por construcción, y el motor
-- de la aplicación vuelve a comprobarlo. Las personas activas sin expediente vigente se reportan:
-- con ellas la plantilla está incompleta y la rotación se muestra como no disponible, nunca 0.
begin;
create function public.hr_workforce_rotation(p_org uuid,p_actor uuid,p_from date,p_to date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare v_result jsonb;
begin
 if p_org is null or p_from is null or p_to is null or p_to<=p_from or p_to-p_from>366 then
  raise exception 'INVALID_PERIOD';end if;
 if not exists(select 1 from public.organization_memberships m where m.organization_id=p_org
  and m.user_id=p_actor and m.active and m.role in ('owner','admin')) then raise exception 'FORBIDDEN';end if;
 with c as materialized (
  select k.id,k.user_id,k.started_on,k.ended_on,
   exists(select 1 from public.hr_employee_contracts prior where prior.organization_id=k.organization_id
    and prior.user_id=k.user_id and prior.contract_status<>'DRAFT' and prior.started_on<k.started_on) as rehire,
   coalesce((select nullif(btrim(v.department),'') from public.hr_employee_contract_versions v
    where v.organization_id=k.organization_id and v.contract_id=k.id
      and v.effective_date<=least(coalesce(k.ended_on,p_to-1),p_to-1)
    order by v.effective_date desc,v.version_no desc limit 1),'Sin departamento') as department
  from public.hr_employee_contracts k
  where k.organization_id=p_org and k.contract_status<>'DRAFT'
   and k.started_on<p_to and (k.ended_on is null or k.ended_on>=p_from)
 ), flags as (
  select c.*,
   (c.started_on<p_from) as at_open,
   (c.ended_on is null or c.ended_on>=p_to) as at_close,
   (c.started_on>=p_from and c.started_on<p_to) as entered,
   (c.ended_on is not null and c.ended_on>=p_from and c.ended_on<p_to) as departed
  from c
 ), events as (
  select f.id::text||':in' as id,f.user_id::text as employee,case when f.rehire then 'REHIRE' else 'HIRE' end as type,
   f.started_on as day,f.department from flags f where f.entered
  union all
  select f.id::text||':out',f.user_id::text,'DEPARTURE',f.ended_on,f.department from flags f where f.departed
 ), departments as (
  select f.department,
   count(*) filter (where f.at_open) as opening,count(*) filter (where f.at_close) as closing,
   count(*) filter (where f.entered and not f.rehire) as hires,count(*) filter (where f.entered and f.rehire) as rehires,
   count(*) filter (where f.departed) as departures
  from flags f group by f.department
 )
 select jsonb_build_object(
  'openingHeadcount',(select count(*) from flags where at_open),
  'closingHeadcount',(select count(*) from flags where at_close),
  'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'employeeId',e.employee,'type',e.type,
     'effectiveAtUtc',to_char(e.day,'YYYY-MM-DD')||'T00:00:00.000Z') order by e.day,e.id) from events e),'[]'::jsonb),
  'departments',coalesce((select jsonb_agg(jsonb_build_object('name',d.department,'openingHeadcount',d.opening,
     'closingHeadcount',d.closing,'hires',d.hires,'rehires',d.rehires,'departures',d.departures)
     order by d.departures desc,d.department) from departments d),'[]'::jsonb),
  'activeMembersWithoutContract',(select count(*) from public.organization_memberships m
    where m.organization_id=p_org and m.active and not exists(select 1 from public.hr_employee_contracts k
     where k.organization_id=m.organization_id and k.user_id=m.user_id and k.contract_status='ACTIVE'
      and k.started_on<=current_date and (k.ended_on is null or k.ended_on>=current_date))),
  'computedAt',now()
 ) into v_result;
 return v_result;
end $$;
revoke all on function public.hr_workforce_rotation(uuid,uuid,date,date) from public,anon,authenticated;
grant execute on function public.hr_workforce_rotation(uuid,uuid,date,date) to service_role;
commit;

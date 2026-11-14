-- Reforma MX de 40 horas: calendario de topes por año y tope semanal de alertas que sigue el calendario legal.
-- SOLO REPO: no aplicar en QA compartida ni en producción sin revisión. No modifica periodos cerrados
-- (no toca tt_calculated_timecards, tt_payroll_periods ni snapshots de política).
-- Todos los umbrales están POR VALIDAR CON ABOGADO LABORAL.

create table if not exists public.tt_mx_labor_limit_schedule (
 effective_year integer primary key check(effective_year between 2026 and 2100),
 ordinary_weekly_minutes integer not null check(ordinary_weekly_minutes between 0 and 10080),
 double_overtime_weekly_minutes integer not null check(double_overtime_weekly_minutes between 0 and 10080),
 validation_status text not null default 'PENDING_LABOR_LAWYER_REVIEW'
  check(validation_status in ('PENDING_LABOR_LAWYER_REVIEW','VALIDATED')),
 note text not null default 'por validar con abogado laboral',
 created_at timestamptz not null default now()
);
alter table public.tt_mx_labor_limit_schedule enable row level security;
revoke all on public.tt_mx_labor_limit_schedule from public,anon,authenticated;
grant select on public.tt_mx_labor_limit_schedule to service_role;

insert into public.tt_mx_labor_limit_schedule(effective_year,ordinary_weekly_minutes,double_overtime_weekly_minutes) values
 (2026,2880,540),(2027,2760,540),(2028,2640,600),(2029,2520,660),(2030,2400,720)
on conflict (effective_year) do nothing;

-- Las filas son histórico: no se editan ni borran (los recálculos de periodos pasados deben ser estables).
create or replace function public.tt_mx_labor_limit_schedule_immutable() returns trigger
language plpgsql set search_path=public as $$
begin
 if tg_op='DELETE' then raise exception 'MX_LIMIT_SCHEDULE_IMMUTABLE'; end if;
 if new.effective_year<>old.effective_year or new.ordinary_weekly_minutes<>old.ordinary_weekly_minutes
    or new.double_overtime_weekly_minutes<>old.double_overtime_weekly_minutes then
  raise exception 'MX_LIMIT_SCHEDULE_IMMUTABLE'; end if;
 return new;
end $$;
drop trigger if exists tt_mx_labor_limit_schedule_guard on public.tt_mx_labor_limit_schedule;
create trigger tt_mx_labor_limit_schedule_guard before update or delete on public.tt_mx_labor_limit_schedule
 for each row execute function public.tt_mx_labor_limit_schedule_immutable();

-- Tope semanal de alertas: seguir el calendario legal o un tope propio (solo más estricto en código).
alter table public.tt_approval_settings
 add column if not exists weekly_overtime_limit_source text not null default 'LEGAL_SCHEDULE'
 check(weekly_overtime_limit_source in ('LEGAL_SCHEDULE','ORG_OVERRIDE'));
-- Filas existentes con un valor distinto del predeterminado histórico (540) se conservan como tope propio.
update public.tt_approval_settings set weekly_overtime_limit_source='ORG_OVERRIDE'
 where weekly_overtime_limit_minutes<>540 and weekly_overtime_limit_source='LEGAL_SCHEDULE';
